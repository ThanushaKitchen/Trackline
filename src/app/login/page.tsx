"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const [providers, setProviders] = useState({ google: false, github: false });

  useEffect(() => { fetch("/api/auth/providers").then((response) => response.json()).then(setProviders).catch(() => undefined); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault(); setLoading(true); setError(""); setNeedsVerification(false); setResendMessage("");
    const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    const result = await response.json();
    setLoading(false);
    if (!response.ok) { setError(result.error ?? "Sign in failed."); setNeedsVerification(response.status === 403); return; }
    const requested = new URLSearchParams(window.location.search).get("returnTo");
    const returnTo = requested?.startsWith("/") && !requested.startsWith("//") ? requested : "/";
    router.push(result.data?.onboardingCompleted ? returnTo : `/onboarding?returnTo=${encodeURIComponent(returnTo)}`); router.refresh();
  }

  async function resendVerification() {
    setResending(true); setResendMessage("");
    const response = await fetch("/api/auth/resend-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    const result = await response.json(); setResending(false);
    setResendMessage(response.ok ? result.message : result.error);
  }

  function useDemo() { setEmail("demo@trackline.dev"); setPassword("TracklineDemo123!"); setError(""); }

  return <main className="grid min-h-screen bg-[#f3f7f4] lg:grid-cols-[1.05fr_.95fr]">
    <section className="hidden bg-[#0c1b13] p-12 text-white lg:flex lg:flex-col"><div className="flex items-center gap-3"><div className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-[#35b878] to-[#14764d] text-xl font-black">T</div><div><div className="font-bold">Trackline</div><div className="text-xs text-white/50">Issue tracking</div></div></div><div className="my-auto max-w-xl"><div className="text-xs font-bold uppercase tracking-[.22em] text-[#65c697]">Plan · Build · Verify</div><h1 className="mt-5 text-5xl font-bold leading-[1.08] tracking-[-.04em]">Keep every issue, decision, and test on one clear track.</h1><p className="mt-6 max-w-lg text-lg leading-8 text-white/60">A focused workspace for product, engineering, and QA teams.</p></div><div className="text-xs text-white/35">Trackline · Secure workspace access</div></section>
    <section className="flex items-center justify-center p-6"><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-[#dce7e0] bg-white p-8 shadow-[0_20px_60px_rgba(12,40,25,.08)]"><div className="mb-8 lg:hidden"><div className="grid size-11 place-items-center rounded-xl bg-[#177a50] text-xl font-black text-white">T</div></div><div className="text-xs font-bold uppercase tracking-widest text-[#177a50]">Welcome back</div><h2 className="mt-2 text-3xl font-bold tracking-tight text-[#142019]">Sign in to Trackline</h2><p className="mt-2 text-sm text-[#6b7a71]">Use your workspace account to continue.</p>
      {error && <div role="alert" className="mt-5 rounded-xl border border-[#c7d9ce] bg-[#f0f5f2] p-3 text-sm font-semibold text-[#1d3a2a]">{error}{needsVerification && <button type="button" disabled={resending || !email} onClick={resendVerification} className="mt-3 block w-full rounded-lg border border-[#9fc4ae] bg-white px-3 py-2 text-xs font-bold text-[#176b48] disabled:opacity-60">{resending ? "Sending…" : "Resend verification email"}</button>}{resendMessage && <span role="status" className="mt-2 block text-xs font-normal leading-5">{resendMessage}</span>}</div>}
      <label className="mt-7 block text-xs font-bold text-[#405048]">Email</label><input required type="email" autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setNeedsVerification(false); setResendMessage(""); }} className="mt-2 w-full rounded-xl border border-[#cedbd3] px-4 py-3 outline-none focus:border-[#177a50] focus:ring-2 focus:ring-[#177a50]/10" placeholder="you@company.com" />
      <div className="mt-5 flex items-center justify-between"><label className="text-xs font-bold text-[#405048]">Password</label><Link href="/forgot-password" className="text-xs font-bold text-[#177a50]">Forgot password?</Link></div><input required minLength={8} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-[#cedbd3] px-4 py-3 outline-none focus:border-[#177a50] focus:ring-2 focus:ring-[#177a50]/10" placeholder="Enter your password" />
      <button disabled={loading} className="mt-7 w-full rounded-xl bg-[#177a50] px-5 py-3.5 text-sm font-bold text-white hover:bg-[#105f3e] disabled:opacity-60">{loading ? "Signing in…" : "Sign in"}</button>
      <div className="my-5 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />or continue with<span className="h-px flex-1 bg-slate-200" /></div><div className="grid grid-cols-2 gap-3"><button type="button" disabled={!providers.google} onClick={() => window.location.assign(`/api/auth/oauth/google/start?returnTo=${encodeURIComponent(new URLSearchParams(window.location.search).get("returnTo") ?? "/")}`)} className="rounded-xl border border-[#cbd9d0] px-3 py-3 text-sm font-bold text-[#24372c] hover:bg-[#f1f6f3] disabled:cursor-not-allowed disabled:opacity-40">G&nbsp; Google</button><button type="button" disabled={!providers.github} onClick={() => window.location.assign(`/api/auth/oauth/github/start?returnTo=${encodeURIComponent(new URLSearchParams(window.location.search).get("returnTo") ?? "/")}`)} className="rounded-xl border border-[#cbd9d0] bg-[#111a16] px-3 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">●&nbsp; GitHub</button></div>{(!providers.google || !providers.github) && <p className="mt-2 text-center text-[10px] text-slate-400">OAuth buttons activate when provider credentials are configured.</p>}
      <div className="my-5 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />Development demo<span className="h-px flex-1 bg-slate-200" /></div><button type="button" onClick={useDemo} className="w-full rounded-xl border border-[#cbd9d0] px-5 py-3 text-sm font-bold text-[#185f40] hover:bg-[#f1f6f3]">Use demo credentials</button><p className="mt-5 text-center text-sm text-[#65756b]">New to Trackline? <Link href="/signup" className="font-bold text-[#177a50]">Create an account</Link></p>
    </form></section>
  </main>;
}
