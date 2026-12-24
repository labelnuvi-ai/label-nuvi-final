import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { calculateServerOrderPricing } from "@/lib/checkout/serverPricing";

export async function GET() {
  const available = Boolean(
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
  );
  return NextResponse.json({ available });
}

export async function POST(req: NextRequest) {
  try {
    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return NextResponse.json(
        { error: "Razorpay environment credentials missing" },
        { status: 500 }
      );
    }

    const body = await req.json();
    const pricing = await calculateServerOrderPricing(body?.items);

    if (pricing.amountInPaise < 100) {
      return NextResponse.json(
        { error: "Amount must be at least 100 paise (1 INR)" },
        { status: 400 }
      );
    }

    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const order = await razorpay.orders.create({
      amount: pricing.amountInPaise,
      currency: "INR",
      receipt: `rcpt_${crypto.randomUUID().slice(0, 8)}`,
    });

    return NextResponse.json({
      id: order.id,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      receipt: order.receipt,
      status: order.status,
    });
  } catch (error: any) {
    const cause = error?.cause;
    console.error("Error creating Razorpay order:", {
      message: error?.message,
      causeCode: cause?.code,
      causeMessage: cause?.message,
      causeHostname: cause?.hostname,
    });
    const statusCode = error?.statusCode || error?.status || 500;
    return NextResponse.json(
      { error: error?.message || "Failed to create Razorpay order" },
      { status: statusCode }
    );
  }
}
