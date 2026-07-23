"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";

type Invitation = { email: string; role: string; organizationName: string; invitedByName: string; expiresAt: string };

export default function InvitePage() { return <Suspense fallback={<AuthShell eyebrow="Workspace invitation" title="Open invitation" subtitle="Checking your invitation…"><div /></AuthShell>}><InviteContent /></Suspense>; }

function InviteContent() {
  const token = useSearchParams().get("token") ?? ""; const [invitation, setInvitation] = useState<Invitation | null>(null); const [error, setError] = useState(""); const [accepting, setAccepting] = useState(false); const [accepted, setAccepted] = useState(false);
  useEffect(() => { if (!token) return; fetch(`/api/invitations/${encodeURIComponent(token)}`).then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result.error); setInvitation(result.data); }).catch((reason) => setError(reason instanceof Error ? reason.message : "Could not load invitation")); }, [token]);
  async function accept() { setAccepting(true); setError(""); const response = await fetch(`/api/invitations/${encodeURIComponent(token)}`, { method: "POST" }); const result = await response.json(); setAccepting(false); if (response.status === 401) { window.location.assign(`/login?returnTo=${encodeURIComponent(`/invite?token=${token}`)}`); return; } if (!response.ok) { setError(result.error); return; } setAccepted(true); }
  const returnTo = `/invite?token=${token}`; const visibleError = !token ? "This invitation link is incomplete." : error;
  return <AuthShell eyebrow="Workspace invitation" title={accepted ? "Invitation accepted" : invitation ? `Join ${invitation.organizationName}` : "Open invitation"} subtitle={accepted ? "Your workspace membership is ready." : invitation ? `${invitation.invitedByName} invited ${invitation.email} as ${invitation.role.toLowerCase()}.` : "Checking your invitation…"}>{visibleError && <div role="alert" className="mt-6 rounded-xl border bg-[#f4f7f5] p-4 text-sm font-semibold">{visibleError}</div>}{accepted ? <Link href="/" className="mt-7 block rounded-xl bg-[#177a50] px-5 py-3.5 text-center text-sm font-bold text-white">Open Trackline</Link> : invitation && <><button type="button" disabled={accepting} onClick={accept} className="mt-7 w-full rounded-xl bg-[#177a50] px-5 py-3.5 text-sm font-bold text-white disabled:opacity-50">{accepting ? "Joining…" : "Accept invitation"}</button><p className="mt-4 text-center text-xs text-slate-500">Sign in or create an account using <b>{invitation.email}</b>.</p><div className="mt-4 grid grid-cols-2 gap-3"><Link href={`/login?returnTo=${encodeURIComponent(returnTo)}`} className="rounded-xl border px-4 py-3 text-center text-sm font-bold">Sign in</Link><Link href={`/signup?returnTo=${encodeURIComponent(returnTo)}&email=${encodeURIComponent(invitation.email)}`} className="rounded-xl border px-4 py-3 text-center text-sm font-bold">Create account</Link></div></>}</AuthShell>;
}
