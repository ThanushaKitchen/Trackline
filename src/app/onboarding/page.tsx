"use client";

import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

type OrganizationRole = "ADMIN" | "MEMBER";
type ProjectRole = "LEAD" | "MEMBER" | "VIEWER";
type Teammate = { id: string; name: string; email: string; organizationRole: OrganizationRole; projectRole: ProjectRole };
type Setup = {
  organizationId: string;
  projectId: string;
  profile: { name: string; email: string; jobTitle: string };
  organization: { name: string; industry: string; sizeBand: "JUST_ME" | "2_10" | "11_50" | "51_200" | "201_PLUS" };
  project: { name: string; key: string; description: string };
  teammates: Teammate[];
};
type Invitation = { email: string; inviteUrl: string };

const emptySetup: Setup = {
  organizationId: "", projectId: "",
  profile: { name: "", email: "", jobTitle: "" },
  organization: { name: "", industry: "", sizeBand: "2_10" },
  project: { name: "", key: "TL", description: "" },
  teammates: [],
};
const steps = [
  { label: "About you", caption: "Your Trackline profile", icon: "01" },
  { label: "Organization", caption: "Company and team size", icon: "02" },
  { label: "First project", caption: "The work you will track", icon: "03" },
  { label: "Your people", caption: "Members and their roles", icon: "04" },
];

export default function OnboardingPage() {
  return <Suspense fallback={<LoadingScreen />}><OnboardingWizard /></Suspense>;
}

function OnboardingWizard() {
  const searchParams = useSearchParams();
  const [step, setStep] = useState(0);
  const [setup, setSetup] = useState<Setup>(emptySetup);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const requested = searchParams.get("returnTo");
  const returnTo = requested?.startsWith("/") && !requested.startsWith("//") ? requested : "/";
  const editMode = searchParams.get("edit") === "1";

  useEffect(() => {
    void fetch("/api/onboarding", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (response.status === 401) { window.location.assign(`/login?returnTo=${encodeURIComponent("/onboarding")}`); return; }
        if (!response.ok) throw new Error(result.error ?? "Setup is unavailable.");
        if (result.data.completed && !editMode) { window.location.assign(returnTo); return; }
        setSetup({
          organizationId: result.data.organization.id,
          projectId: result.data.project.id,
          profile: result.data.profile,
          organization: { name: result.data.organization.name, industry: result.data.organization.industry, sizeBand: result.data.organization.sizeBand },
          project: { name: result.data.project.name, key: result.data.project.key, description: result.data.project.description },
          teammates: [],
        });
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Setup is unavailable."))
      .finally(() => setLoading(false));
  }, [editMode, returnTo]);

  const canContinue = useMemo(() => {
    if (step === 0) return setup.profile.name.trim().length >= 2 && setup.profile.jobTitle.trim().length >= 2;
    if (step === 1) return setup.organization.name.trim().length >= 2 && setup.organization.industry.trim().length >= 2;
    if (step === 2) return setup.project.name.trim().length >= 2 && /^[A-Z][A-Z0-9]{1,9}$/.test(setup.project.key);
    return setup.teammates.every((person) => person.name.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email));
  }, [setup, step]);

  function next() { if (canContinue) { setError(""); setStep((value) => Math.min(value + 1, steps.length - 1)); } else setError("Complete the required details before continuing."); }
  function addTeammate() { setSetup((current) => ({ ...current, teammates: [...current.teammates, { id: crypto.randomUUID(), name: "", email: "", organizationRole: "MEMBER", projectRole: "MEMBER" }] })); }
  function updateTeammate(id: string, patch: Partial<Teammate>) { setSetup((current) => ({ ...current, teammates: current.teammates.map((person) => person.id === id ? { ...person, ...patch } : person) })); }
  function removeTeammate(id: string) { setSetup((current) => ({ ...current, teammates: current.teammates.filter((person) => person.id !== id) })); }

  async function finish(event: FormEvent) {
    event.preventDefault();
    if (!canContinue) { setError("Complete or remove each unfinished teammate row."); return; }
    setSaving(true); setError("");
    const teammates = setup.teammates.map((person) => ({ name: person.name, email: person.email, organizationRole: person.organizationRole, projectRole: person.projectRole }));
    const response = await fetch("/api/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...setup, teammates }) });
    const result = await response.json();
    setSaving(false);
    if (!response.ok) { setError(result.error ?? "Workspace setup could not be saved."); return; }
    setInvitations(result.data.invitations ?? []); setComplete(true);
  }

  if (loading) return <LoadingScreen />;
  if (complete) return <CompletionScreen organizationName={setup.organization.name} projectName={setup.project.name} invitations={invitations} returnTo={returnTo} />;

  return <main className="min-h-screen bg-[#eff5f1] text-[#142019] lg:grid lg:grid-cols-[360px_1fr]">
    <aside className="relative overflow-hidden bg-[#0b1d14] p-7 text-white lg:min-h-screen lg:p-10">
      <div className="absolute -right-28 -top-24 size-72 rounded-full border border-[#45bd80]/15 bg-[#17472f]/40" />
      <div className="relative flex items-center gap-3"><div className="grid size-12 place-items-center rounded-2xl bg-[#35b878] text-xl font-black text-[#092016]">T</div><div><div className="font-bold">Trackline</div><div className="text-xs text-white/45">Workspace setup</div></div></div>
      <div className="relative mt-12 hidden lg:block"><div className="text-xs font-bold uppercase tracking-[.22em] text-[#62ce97]">Your starting line</div><h1 className="mt-4 max-w-xs text-4xl font-bold leading-tight tracking-[-.04em]">Build the workspace around your real team.</h1><p className="mt-4 max-w-xs text-sm leading-6 text-white/55">Tell us who you are, where you work, and what your team is shipping. You can change everything later.</p></div>
      <ol className="relative mt-8 grid grid-cols-4 gap-2 lg:mt-14 lg:block lg:space-y-3">{steps.map((item, index) => <li key={item.label}><button type="button" onClick={() => index < step && setStep(index)} className={`flex w-full items-center gap-3 rounded-xl p-2 text-left transition lg:p-3 ${index === step ? "bg-white/12" : index < step ? "text-white" : "text-white/35"}`}><span className={`grid size-8 shrink-0 place-items-center rounded-lg text-[10px] font-black ${index < step ? "bg-[#35b878] text-[#092016]" : index === step ? "border border-[#57cc91] text-[#68d59f]" : "border border-white/10"}`}>{index < step ? "✓" : item.icon}</span><span className="hidden lg:block"><b className="block text-sm">{item.label}</b><span className="mt-0.5 block text-[11px] text-white/40">{item.caption}</span></span></button></li>)}</ol>
      <div className="relative mt-7 hidden border-t border-white/10 pt-5 text-xs text-white/35 lg:block">Secure setup · Saved to Supabase only when finished</div>
    </aside>

    <section className="flex min-h-[calc(100vh-128px)] items-center justify-center p-5 lg:min-h-screen lg:p-10">
      <form onSubmit={finish} className="w-full max-w-3xl rounded-3xl border border-[#d8e5dd] bg-white p-6 shadow-[0_24px_80px_rgba(12,45,27,.09)] sm:p-9 lg:p-11">
        <div className="flex items-center justify-between"><div className="text-xs font-bold uppercase tracking-[.18em] text-[#168156]">Step {step + 1} of {steps.length}</div><div className="text-xs font-semibold text-[#819087]">{Math.round(((step + 1) / steps.length) * 100)}% complete</div></div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#e7efea]"><div className="h-full rounded-full bg-[#2caf70] transition-all" style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div>
        {error && <div role="alert" className="mt-5 rounded-xl border border-[#c6ddcf] bg-[#f0f7f3] p-3 text-sm font-semibold text-[#24543b]">{error}</div>}

        {step === 0 && <StepFrame eyebrow="Personal details" title="First, tell us about you" description="This is how teammates will recognize you across projects, issues, and activity.">
          <div className="grid gap-5 sm:grid-cols-2"><Field label="Full name"><input autoFocus required value={setup.profile.name} onChange={(event) => setSetup({ ...setup, profile: { ...setup.profile, name: event.target.value } })} className={inputClass} placeholder="Dheeraj K" /></Field><Field label="Job title"><input required value={setup.profile.jobTitle} onChange={(event) => setSetup({ ...setup, profile: { ...setup.profile, jobTitle: event.target.value } })} className={inputClass} placeholder="Founder, Product Manager…" /></Field></div>
          <Field label="Account email" hint="Sign-in email cannot be changed here"><input readOnly value={setup.profile.email} className={`${inputClass} bg-[#f4f7f5] text-[#708078]`} /></Field>
        </StepFrame>}

        {step === 1 && <StepFrame eyebrow="Organization details" title="Where does your team work?" description="We will use this company name throughout Trackline and tailor your workspace context.">
          <Field label="Company or organization name"><input autoFocus required value={setup.organization.name} onChange={(event) => setSetup({ ...setup, organization: { ...setup.organization, name: event.target.value } })} className={inputClass} placeholder="Acme Studio" /></Field>
          <div className="grid gap-5 sm:grid-cols-2"><Field label="Industry"><input required value={setup.organization.industry} onChange={(event) => setSetup({ ...setup, organization: { ...setup.organization, industry: event.target.value } })} className={inputClass} placeholder="Software, Finance, Healthcare…" /></Field><Field label="Organization size"><select value={setup.organization.sizeBand} onChange={(event) => setSetup({ ...setup, organization: { ...setup.organization, sizeBand: event.target.value as Setup["organization"]["sizeBand"] } })} className={inputClass}><option value="JUST_ME">Just me</option><option value="2_10">2–10 people</option><option value="11_50">11–50 people</option><option value="51_200">51–200 people</option><option value="201_PLUS">201+ people</option></select></Field></div>
        </StepFrame>}

        {step === 2 && <StepFrame eyebrow="Project details" title="What are you working on first?" description="Your first project receives a Jira-style key and a ready-to-use workflow board.">
          <div className="grid gap-5 sm:grid-cols-[1fr_140px]"><Field label="Project name"><input autoFocus required value={setup.project.name} onChange={(event) => setSetup({ ...setup, project: { ...setup.project, name: event.target.value } })} className={inputClass} placeholder="Trackline launch" /></Field><Field label="Project key" hint="2–10 letters/numbers"><input required minLength={2} maxLength={10} value={setup.project.key} onChange={(event) => setSetup({ ...setup, project: { ...setup.project, key: event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") } })} className={`${inputClass} uppercase`} placeholder="TL" /></Field></div>
          <Field label="Project purpose"><textarea value={setup.project.description} onChange={(event) => setSetup({ ...setup, project: { ...setup.project, description: event.target.value } })} className={`${inputClass} min-h-28 resize-none`} placeholder="What should this team plan, build, and deliver?" /></Field>
          <div className="rounded-2xl border border-[#cfe3d7] bg-[#f2f8f4] p-4"><div className="text-xs font-bold uppercase tracking-wider text-[#168156]">Workflow included</div><div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#476156]"><span className="rounded-lg bg-white px-3 py-2">Backlog</span><span>→</span><span className="rounded-lg bg-white px-3 py-2">To do</span><span>→</span><span className="rounded-lg bg-white px-3 py-2">In progress</span><span>→</span><span className="rounded-lg bg-white px-3 py-2">In review</span><span>→</span><span className="rounded-lg bg-white px-3 py-2">Done</span></div></div>
        </StepFrame>}

        {step === 3 && <StepFrame eyebrow="People and roles" title="Bring your launch team" description={`Everyone below will be added to ${setup.project.name || "your project"}. Existing Trackline accounts join immediately; others receive secure invitation links.`}>
          {setup.teammates.length === 0 ? <button type="button" onClick={addTeammate} className="grid w-full place-items-center rounded-2xl border-2 border-dashed border-[#bfd7c8] bg-[#f7faf8] p-9 text-center hover:border-[#62b987] hover:bg-[#f0f8f3]"><span className="grid size-12 place-items-center rounded-full bg-[#dff1e7] text-2xl text-[#177a50]">＋</span><b className="mt-3 text-sm">Add your first teammate</b><span className="mt-1 text-xs text-slate-500">You can also finish now and invite people later.</span></button> : <div className="space-y-3">{setup.teammates.map((person, index) => <div key={person.id} className="rounded-2xl border border-[#dce7e0] bg-[#fbfdfc] p-4"><div className="flex items-center justify-between"><div className="text-xs font-bold text-[#177a50]">Teammate {index + 1} · {setup.project.name}</div><button type="button" onClick={() => removeTeammate(person.id)} className="rounded-lg px-2 py-1 text-xs font-bold text-slate-400 hover:bg-slate-100">Remove</button></div><div className="mt-3 grid gap-3 sm:grid-cols-2"><input aria-label={`Teammate ${index + 1} name`} required value={person.name} onChange={(event) => updateTeammate(person.id, { name: event.target.value })} className={compactInputClass} placeholder="Full name" /><input aria-label={`Teammate ${index + 1} email`} required type="email" value={person.email} onChange={(event) => updateTeammate(person.id, { email: event.target.value })} className={compactInputClass} placeholder="name@company.com" /><select aria-label={`Teammate ${index + 1} organization role`} value={person.organizationRole} onChange={(event) => updateTeammate(person.id, { organizationRole: event.target.value as OrganizationRole })} className={compactInputClass}><option value="MEMBER">Organization member</option><option value="ADMIN">Organization administrator</option></select><select aria-label={`Teammate ${index + 1} project role`} value={person.projectRole} onChange={(event) => updateTeammate(person.id, { projectRole: event.target.value as ProjectRole })} className={compactInputClass}><option value="LEAD">Project lead</option><option value="MEMBER">Project member</option><option value="VIEWER">Project viewer</option></select></div></div>)}</div>}
          {setup.teammates.length > 0 && setup.teammates.length < 20 && <button type="button" onClick={addTeammate} className="mt-4 rounded-xl border border-[#bdd3c5] px-4 py-2.5 text-xs font-bold text-[#176b48] hover:bg-[#f0f7f3]">＋ Add another teammate</button>}
          <div className="mt-5 rounded-xl bg-[#f2f6f3] p-4 text-xs leading-5 text-[#65756b]"><b className="text-[#314a3d]">Role guide:</b> Administrators manage people and projects. Project leads organize delivery. Members contribute work. Viewers have read-focused access.</div>
        </StepFrame>}

        <div className="mt-9 flex items-center justify-between border-t border-[#e4ebe6] pt-6"><button type="button" disabled={step === 0 || saving} onClick={() => { setError(""); setStep((value) => Math.max(0, value - 1)); }} className="rounded-xl px-4 py-3 text-sm font-bold text-[#63736a] hover:bg-[#f1f5f2] disabled:invisible">← Back</button>{step < steps.length - 1 ? <button type="button" onClick={next} className="rounded-xl bg-[#177a50] px-6 py-3 text-sm font-bold text-white shadow-[0_8px_18px_rgba(23,122,80,.18)] hover:bg-[#105f3e]">Continue →</button> : <button disabled={saving} className="rounded-xl bg-[#10251b] px-6 py-3 text-sm font-bold text-white shadow-[0_8px_18px_rgba(16,37,27,.18)] disabled:opacity-60">{saving ? "Building workspace…" : editMode ? "Save workspace setup" : "Launch Trackline"}</button>}</div>
      </form>
    </section>
  </main>;
}

function StepFrame({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children: React.ReactNode }) {
  return <div className="mt-8"><div className="text-xs font-bold uppercase tracking-[.16em] text-[#27815a]">{eyebrow}</div><h2 className="mt-2 text-3xl font-bold tracking-[-.03em] sm:text-4xl">{title}</h2><p className="mt-3 max-w-2xl text-sm leading-6 text-[#6a7a71]">{description}</p><div className="mt-8 space-y-5">{children}</div></div>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="block"><span className="flex items-center justify-between text-xs font-bold text-[#405048]"><span>{label}</span>{hint && <span className="font-normal text-slate-400">{hint}</span>}</span><span className="mt-2 block">{children}</span></label>;
}

function CompletionScreen({ organizationName, projectName, invitations, returnTo }: { organizationName: string; projectName: string; invitations: Invitation[]; returnTo: string }) {
  return <main className="grid min-h-screen place-items-center bg-[#0d2117] p-5 text-[#142019]"><section className="w-full max-w-2xl rounded-3xl bg-white p-7 text-center shadow-2xl sm:p-11"><div className="mx-auto grid size-16 place-items-center rounded-2xl bg-[#dff3e7] text-3xl text-[#177a50]">✓</div><div className="mt-6 text-xs font-bold uppercase tracking-[.2em] text-[#168156]">Workspace ready</div><h1 className="mt-2 text-4xl font-bold tracking-[-.04em]">Welcome to {organizationName}</h1><p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[#68786f]">Your <b>{projectName}</b> board and team roles are configured. Trackline is ready for your first issue.</p>{invitations.length > 0 && <div className="mt-7 rounded-2xl border border-[#cae1d3] bg-[#f2f8f4] p-5 text-left"><div className="text-xs font-bold uppercase tracking-wider text-[#176b48]">Share these invitation links</div>{invitations.map((item) => <div key={item.email} className="mt-3"><div className="mb-1 text-xs font-semibold text-[#4e6257]">{item.email}</div><div className="flex gap-2"><input readOnly value={item.inviteUrl} className="min-w-0 flex-1 rounded-lg border bg-white px-3 py-2 text-xs" /><button type="button" onClick={() => navigator.clipboard.writeText(item.inviteUrl)} className="rounded-lg border bg-white px-3 py-2 text-xs font-bold">Copy</button></div></div>)}</div>}<button type="button" onClick={() => window.location.assign(returnTo)} className="mt-8 w-full rounded-xl bg-[#177a50] px-6 py-4 text-sm font-bold text-white hover:bg-[#105f3e]">Open Trackline →</button></section></main>;
}

function LoadingScreen() { return <main className="grid min-h-screen place-items-center bg-[#eff5f1]"><div className="text-center"><div className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#177a50] text-xl font-black text-white">T</div><div className="mt-4 text-sm font-bold text-[#405048]">Preparing your workspace setup…</div></div></main>; }

const inputClass = "w-full rounded-xl border border-[#ccd9d1] bg-white px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-350 focus:border-[#24865c] focus:ring-3 focus:ring-[#2aa66e]/10";
const compactInputClass = "w-full rounded-lg border border-[#cfdbd3] bg-white px-3 py-2.5 text-xs outline-none focus:border-[#24865c]";
