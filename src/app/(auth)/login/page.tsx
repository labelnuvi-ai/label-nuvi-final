"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Mail, Lock, ArrowRight, User, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");
    setIsSubmitting(true);

    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              full_name: fullName,
              phone: phone,
            },
          },
        });
        if (error) throw error;
        if (data.user) {
          await supabase.from("profiles").upsert({
            id: data.user.id,
            full_name: fullName,
            phone: phone,
          });
        }
        setSuccessMsg("Verification link sent. Please verify your email to activate.");
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;

        if (data.user) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("role")
            .eq("id", data.user.id)
            .single();

          if (profile?.role === "admin") {
            router.push("/admin/dashboard");
          } else {
            router.push("/account");
          }
        } else {
          router.push("/account");
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Authentication failed. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg("");
    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) throw error;
    } catch (err: any) {
      setErrorMsg(err.message || "OAuth redirection failed.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 max-w-5xl mx-auto my-4 lg:my-6 px-4 sm:px-6 gap-6 lg:gap-10 font-sans items-stretch">
      {/* Left Lookbook Image (6 cols) */}
      <div className="hidden lg:block lg:col-span-6 relative rounded-[24px] overflow-hidden bg-[#FAF8F5] min-h-[480px] shadow-luxury-lg">
        <Image
          src="/images/login-portrait.jpg"
          alt="LABEL NUVI Atelier"
          fill
          priority
          className="object-cover object-top"
        />
        <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/60 to-transparent flex flex-col justify-end p-8 text-white space-y-1">
          <span className="text-[10px] font-label uppercase tracking-[0.3em] text-[#C8A46B] font-semibold">
            LABEL NUVI ATELIER
          </span>
          <h2 className="text-2xl font-serif-luxury font-light uppercase tracking-wider leading-none">
            CLIENT CONCIERGE
          </h2>
        </div>
      </div>

      {/* Right Login/Signup Form (6 cols) */}
      <div className="lg:col-span-6 flex flex-col justify-center bg-white p-6 sm:p-8 rounded-[24px] border border-neutral-200/50 shadow-luxury-xs space-y-5">
        <div className="space-y-1">
          <span className="text-[10px] font-label uppercase tracking-[0.3em] text-[#706C66] font-semibold block">
            ATELIER ACCESS
          </span>
          <h1 className="text-2xl sm:text-3xl font-serif-luxury font-light uppercase tracking-wider text-[#1a1a1a]">
            {isSignUp ? "CREATE ACCOUNT" : "MEMBER LOGIN"}
          </h1>
        </div>

        {/* Google OAuth Trigger */}
        <button
          onClick={handleGoogleLogin}
          disabled={isSubmitting}
          className="w-full bg-[#FAF8F5] text-[#1a1a1a] border border-neutral-200 py-3 px-6 rounded-full text-xs font-label uppercase tracking-wider font-semibold flex items-center justify-center space-x-3 hover:border-black transition-colors disabled:opacity-50"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
          </svg>
          <span>CONTINUE WITH GOOGLE</span>
        </button>

        <div className="relative text-center border-b border-neutral-200/60 py-2">
          <span className="bg-white px-4 text-[9px] font-label uppercase tracking-widest text-[#706C66] font-semibold absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
            OR WITH PASSWORD
          </span>
        </div>

        {errorMsg && (
          <div className="p-3.5 bg-red-50 text-red-800 text-[11px] rounded-xl font-medium uppercase tracking-wider">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 bg-green-50 text-green-800 text-[11px] rounded-xl font-medium uppercase tracking-wider">
            {successMsg}
          </div>
        )}

        <form onSubmit={handleAuth} className="space-y-3.5">
          {isSignUp && (
            <>
              <div>
                <label className="text-[10px] font-label uppercase tracking-wider text-[#706C66] block mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2 stroke-[1.2]" />
                  <input
                    type="text"
                    required={isSignUp}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Victoria Sterling"
                    className="bg-[#FAF8F5] text-xs font-label pl-12 pr-4 py-3 w-full rounded-full border border-neutral-200 focus:outline-none focus:border-[#1a1a1a]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-label uppercase tracking-wider text-[#706C66] block mb-1.5">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2 stroke-[1.2]" />
                  <input
                    type="tel"
                    required={isSignUp}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="bg-[#FAF8F5] text-xs font-label pl-12 pr-4 py-3 w-full rounded-full border border-neutral-200 focus:outline-none focus:border-[#1a1a1a]"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="text-[10px] font-label uppercase tracking-wider text-[#706C66] block mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2 stroke-[1.2]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@domain.com"
                className="bg-[#FAF8F5] text-xs font-label pl-12 pr-4 py-3 w-full rounded-full border border-neutral-200 focus:outline-none focus:border-[#1a1a1a]"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-label uppercase tracking-wider text-[#706C66] block mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2 stroke-[1.2]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="bg-[#FAF8F5] text-xs font-label pl-12 pr-4 py-3 w-full rounded-full border border-neutral-200 focus:outline-none focus:border-[#1a1a1a]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-[#1a1a1a] text-white text-xs font-label uppercase tracking-[0.2em] py-3.5 font-semibold rounded-full hover:bg-[#C8A46B] transition-colors flex items-center justify-center space-x-2 shadow-luxury-md disabled:opacity-50"
          >
            <span>{isSignUp ? "CREATE ACCOUNT" : "SIGN IN"}</span>
            <ArrowRight className="w-4 h-4 stroke-[1.2]" />
          </button>
        </form>

        <div className="text-center text-xs text-neutral-500 pt-2 font-label">
          {isSignUp ? "Already have an account?" : "New to LABEL NUVI?"}{" "}
          <button
            onClick={() => {
              setIsSignUp(!isSignUp);
              setErrorMsg("");
              setSuccessMsg("");
            }}
            className="text-black font-bold underline uppercase tracking-wider"
          >
            {isSignUp ? "Sign In" : "Create Account"}
          </button>
        </div>
      </div>
    </div>
  );
}
