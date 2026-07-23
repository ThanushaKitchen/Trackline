"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState(""); const [message, setMessage] = useState(""); const [resetUrl, setResetUrl] = useState("");
  async function submit(event: FormEvent) { event.preventDefault(); const response = await fetch("/api/auth/forgot-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }); const result = await response.json(); setMessage(result.message || result.error); setResetUrl(result.resetUrl || ""); }
  return <AuthShell eyebrow="Account recovery" title="Reset your password" subtitle="Enter your account email and we will create a secure recovery link."><form onSubmit={submit}>{message && <div className="mt-6 rounded-xl bg-[#edf5f0] p-4 text-sm">{message}{resetUrl && <a href={resetUrl} className="mt-3 block font-bold text-[#177a50]">Open development reset link →</a>}</div>}<label className="mt-7 block text-xs font-bold">Email</label><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-2 w-full rounded-xl border px-4 py-3" placeholder="you@company.com" /><button className="mt-6 w-full rounded-xl bg-[#177a50] py-3.5 text-sm font-bold text-white">Send reset link</button></form><p className="mt-6 text-center text-sm"><Link href="/login" className="font-bold text-[#177a50]">Back to sign in</Link></p></AuthShell>;
}
