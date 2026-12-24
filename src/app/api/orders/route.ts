import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import Razorpay from "razorpay";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { calculateServerOrderPricing } from "@/lib/checkout/serverPricing";
import { Order } from "@/types";

function createReceiptToken(orderNumber: string): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    throw new Error("Server Supabase configuration missing (SUPABASE_SERVICE_ROLE_KEY)");
  }
  const nonce = crypto.randomBytes(24).toString("hex");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${orderNumber}:${nonce}`)
    .digest("hex");
  return `${nonce}.${sig}`;
}

function verifyReceiptToken(orderNumber: string, token: string): boolean {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !token || !token.includes(".")) return false;
  const [nonce, sig] = token.split(".");
  if (!nonce || !sig || nonce.length < 32) return false;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${orderNumber}:${nonce}`)
    .digest("hex");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const receivedBuf = Buffer.from(sig, "utf8");
  return (
    expectedBuf.length === receivedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, receivedBuf)
  );
}

export async function GET(req: NextRequest) {
  try {
    const orderNumber = req.nextUrl.searchParams.get("orderNumber")?.trim();
    const token = req.nextUrl.searchParams.get("token")?.trim() || "";
    if (!orderNumber) {
      return NextResponse.json({ error: "Missing orderNumber" }, { status: 400 });
    }

    const supabaseAdmin = createAdminSupabaseClient();
    const { data, error } = await supabaseAdmin
      .from("orders")
      .select(
        `
        user_id,
        order_number,
        payment_status,
        total,
        shipping_name,
        shipping_address_line1,
        shipping_city,
        shipping_state,
        shipping_postal_code,
        order_items (
          id,
          product_name,
          size,
          quantity,
          unit_price
        )
      `
      )
      .eq("order_number", orderNumber)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    let authorized = verifyReceiptToken(orderNumber, token);

    if (!authorized) {
      const supabaseAuth = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabaseAuth.auth.getUser();

      if (user) {
        if (data.user_id && data.user_id === user.id) {
          authorized = true;
        } else {
          const { data: profile } = await supabaseAdmin
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .maybeSingle();
          if (profile?.role === "admin") {
            authorized = true;
          }
        }
      }
    }

    if (!authorized) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const receiptOrder = {
      order_number: data.order_number,
      payment_status: data.payment_status,
      total: data.total,
      shipping_name: data.shipping_name,
      shipping_address_line1: data.shipping_address_line1,
      shipping_city: data.shipping_city,
      shipping_state: data.shipping_state,
      shipping_postal_code: data.shipping_postal_code,
      order_items: data.order_items || [],
    };

    return NextResponse.json({ order: receiptOrder });
  } catch (err: any) {
    const cause = err?.cause;
    console.error("GET /api/orders error:", {
      message: err?.message,
      causeCode: cause?.code,
      causeMessage: cause?.message,
      causeHostname: cause?.hostname,
    });
    return NextResponse.json(
      { error: err?.message || "Failed to load order receipt" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const paymentMethod: "razorpay" | "cod" =
      body?.paymentMethod === "cod" ? "cod" : "razorpay";

    const shippingAddress = body?.shippingAddress || {};

    const requiredFields = [
      "fullName",
      "email",
      "phone",
      "addressLine1",
      "city",
      "state",
      "postalCode",
      "country",
    ] as const;

    for (const field of requiredFields) {
      if (!shippingAddress[field] || String(shippingAddress[field]).trim() === "") {
        return NextResponse.json(
          { error: `Missing required shipping field: ${field}` },
          { status: 400 }
        );
      }
    }

    // Read user_id strictly from server session; null for guest checkout
    const supabaseAuth = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabaseAuth.auth.getUser();
    const userId = user?.id ?? null;

    const supabaseAdmin = createAdminSupabaseClient();

    // Calculate prices, shipping, tax and total strictly on the server
    const pricing = await calculateServerOrderPricing(body?.items);

    let paymentId: string | null = null;
    let paymentStatus: "Paid" | "Pending" = "Pending";
    let orderStatus: "Processing" | "Pending" = "Pending";

    if (paymentMethod === "razorpay") {
      const razorpayPaymentId = body?.razorpay_payment_id;
      const razorpayOrderId = body?.razorpay_order_id;
      const razorpaySignature = body?.razorpay_signature;

      if (!razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
        return NextResponse.json(
          { error: "Missing required Razorpay verification parameters" },
          { status: 400 }
        );
      }

      const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
      const keySecret = process.env.RAZORPAY_KEY_SECRET;
      if (!keyId || !keySecret) {
        return NextResponse.json(
          { error: "Razorpay server configuration missing" },
          { status: 500 }
        );
      }

      // 1. Verify HMAC-SHA256 signature
      const expectedSignature = crypto
        .createHmac("sha256", keySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");

      const expectedBuf = Buffer.from(expectedSignature, "utf8");
      const receivedBuf = Buffer.from(String(razorpaySignature), "utf8");
      const signatureValid =
        expectedBuf.length === receivedBuf.length &&
        crypto.timingSafeEqual(expectedBuf, receivedBuf);

      if (!signatureValid) {
        return NextResponse.json(
          { error: "Invalid payment signature. Verification failed." },
          { status: 400 }
        );
      }

      // 2. Prevent saving the same payment twice
      const { data: existingOrder, error: existingErr } = await supabaseAdmin
        .from("orders")
        .select("id, order_number")
        .eq("payment_id", razorpayPaymentId)
        .maybeSingle();

      if (existingErr) {
        return NextResponse.json(
          { error: "Failed to verify payment uniqueness" },
          { status: 500 }
        );
      }

      if (existingOrder) {
        return NextResponse.json({
          success: true,
          orderId: existingOrder.id,
          orderNumber: existingOrder.order_number,
          receiptToken: createReceiptToken(existingOrder.order_number),
          alreadyProcessed: true,
        });
      }

      // 3. Verify with Razorpay API that the paid amount and order match
      const razorpay = new Razorpay({
        key_id: keyId,
        key_secret: keySecret,
      });

      const payment = await razorpay.payments.fetch(razorpayPaymentId);
      if (!payment || payment.order_id !== razorpayOrderId) {
        return NextResponse.json(
          { error: "Payment does not match Razorpay order." },
          { status: 400 }
        );
      }

      if (
        Number(payment.amount) !== pricing.amountInPaise ||
        payment.currency !== "INR"
      ) {
        return NextResponse.json(
          { error: "Paid amount does not match server order total." },
          { status: 400 }
        );
      }

      if (payment.status !== "captured" && payment.status !== "authorized") {
        return NextResponse.json(
          { error: `Payment is not completed (status: ${payment.status}).` },
          { status: 400 }
        );
      }

      paymentId = razorpayPaymentId;
      paymentStatus = "Paid";
      orderStatus = "Processing";
    }

    const now = new Date().toISOString();
    const orderNumber = `NUVI-${Math.floor(10000 + Math.random() * 90000)}`;

    const orderRow = {
      user_id: userId,
      order_number: orderNumber,
      date: now.split("T")[0],
      status: orderStatus,
      subtotal: pricing.subtotal,
      discount: pricing.discount,
      shipping: pricing.shipping,
      total: pricing.total,
      tracking_number: null,
      payment_method: paymentMethod === "razorpay" ? "Razorpay" : "Cash on Delivery",
      payment_status: paymentStatus,
      payment_id: paymentId,
      shipping_name: String(shippingAddress.fullName).trim(),
      shipping_address_line1: String(shippingAddress.addressLine1).trim(),
      shipping_address_line2: shippingAddress.addressLine2
        ? String(shippingAddress.addressLine2).trim()
        : "",
      shipping_city: String(shippingAddress.city).trim(),
      shipping_state: String(shippingAddress.state).trim(),
      shipping_postal_code: String(shippingAddress.postalCode).trim(),
      shipping_country: String(shippingAddress.country).trim(),
      shipping_phone: String(shippingAddress.phone).trim(),
      created_at: now,
    };

    const { data: insertedOrder, error: orderError } = await supabaseAdmin
      .from("orders")
      .insert(orderRow)
      .select("*")
      .single();

    if (orderError || !insertedOrder) {
      console.error("Server order insert failed:", orderError);
      return NextResponse.json(
        { error: orderError?.message || "Failed to save order" },
        { status: 500 }
      );
    }

    const itemRows = pricing.items.map((item) => {
      const isUuid =
        typeof item.productId === "string" &&
        item.productId.includes("-") &&
        item.productId.length === 36;
      return {
        order_id: insertedOrder.id,
        product_id: isUuid ? item.productId : null,
        product_name: item.productName,
        product_image: item.productImage,
        color: item.color,
        size: item.size,
        unit_price: item.unitPrice,
        quantity: item.quantity,
        created_at: now,
      };
    });

    const { error: itemsError } = await supabaseAdmin
      .from("order_items")
      .insert(itemRows);

    if (itemsError) {
      console.error("Server order_items insert failed; rolling back order:", itemsError);
      await supabaseAdmin.from("orders").delete().eq("id", insertedOrder.id);
      return NextResponse.json(
        { error: itemsError.message || "Failed to save order items" },
        { status: 500 }
      );
    }

    // Trigger transactional emails on the server (non-blocking)
    try {
      const { sendEmail } = await import("@/lib/email/sender");
      const {
        orderConfirmationTemplate,
        paymentSuccessTemplate,
        adminNewOrderTemplate,
      } = await import("@/lib/email/templates");

      const formattedOrder: Order = {
        id: insertedOrder.id,
        orderNumber,
        date: orderRow.date,
        status: orderStatus,
        items: pricing.items.map((i, idx) => ({
          id: `oi-${idx}`,
          productId: i.productId,
          productName: i.productName,
          productImage: i.productImage,
          color: i.color,
          size: i.size as any,
          unitPrice: i.unitPrice,
          quantity: i.quantity,
        })),
        subtotal: pricing.subtotal,
        discount: pricing.discount,
        shipping: pricing.shipping,
        tax: pricing.tax,
        total: pricing.total,
        shippingAddress: {
          id: `addr-${insertedOrder.id}`,
          label: "Shipping Address",
          fullName: orderRow.shipping_name,
          email: String(shippingAddress.email).trim(),
          phone: orderRow.shipping_phone,
          addressLine1: orderRow.shipping_address_line1,
          addressLine2: orderRow.shipping_address_line2,
          city: orderRow.shipping_city,
          state: orderRow.shipping_state,
          postalCode: orderRow.shipping_postal_code,
          country: orderRow.shipping_country,
          isDefault: true,
        },
        paymentMethod: orderRow.payment_method,
        paymentStatus,
        paymentId,
        razorpayOrderId: paymentId,
        razorpayPaymentId: paymentId,
      };

      const recipientEmail = String(shippingAddress.email).trim();
      sendEmail({
        to: recipientEmail,
        subject: `Order Confirmation - ${orderNumber} | LABEL NUVI Atelier`,
        html: orderConfirmationTemplate(formattedOrder),
        emailType: "order_confirmation",
        metadata: { orderId: insertedOrder.id, orderNumber },
      });

      if (paymentStatus === "Paid") {
        sendEmail({
          to: recipientEmail,
          subject: `Payment Successful - ${orderNumber} | LABEL NUVI`,
          html: paymentSuccessTemplate(formattedOrder),
          emailType: "payment_successful",
          metadata: { orderId: insertedOrder.id, orderNumber },
        });
      }

      const adminEmail = process.env.ADMIN_EMAIL || "concierge@labelnuvi.com";
      sendEmail({
        to: adminEmail,
        subject: `[ADMIN ALERT] New Order ${orderNumber} Received`,
        html: adminNewOrderTemplate(formattedOrder),
        emailType: "admin_new_order",
        metadata: { orderId: insertedOrder.id, orderNumber },
      });
    } catch (emailErr) {
      console.error("Non-blocking email trigger error:", emailErr);
    }

    return NextResponse.json({
      success: true,
      orderId: insertedOrder.id,
      orderNumber,
      receiptToken: createReceiptToken(orderNumber),
      total: pricing.total,
    });
  } catch (err: any) {
    const cause = err?.cause;
    console.error("POST /api/orders error:", {
      message: err?.message,
      causeCode: cause?.code,
      causeMessage: cause?.message,
      causeHostname: cause?.hostname,
    });
    return NextResponse.json(
      { error: err?.message || "Order placement failed" },
      { status: 500 }
    );
  }
}
