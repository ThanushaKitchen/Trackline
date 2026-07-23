"use client";

import { FormEvent, useState } from "react";

export type TestCaseRecord = {
  id: string;
  title: string;
  preconditions: string;
  steps: string[];
  expectedResult: string;
  status: "DRAFT" | "READY" | "PASSED" | "FAILED" | "BLOCKED";
};

export type CommentRecord = { id: string; body: string; createdAt: string; author: { name: string } };

export type IssueDraft = {
  title: string;
  description: string;
  type: string;
  priority: string;
  status: string;
  assignee: string;
  points: number;
  parentId: string;
  dueDate: string;
};

type DialogIssue = Omit<IssueDraft, "parentId" | "dueDate"> & { id: string; key: string; parentId?: string | null; dueDate?: string | null; childTotal?: number; childDone?: number; testCases?: TestCaseRecord[] };
type HierarchyIssue = { id: string; key: string; title: string; type: string; parentId?: string | null };
type Option = { id: string; name: string; initials?: string };

export function IssueDialog({ issue, issues, columns, members, saving, comments, watching, onClose, onSave, onAddTestCase, onUpdateTestStatus, onAddComment, onToggleWatch, onDelete }: {
  issue: DialogIssue | null;
  issues: HierarchyIssue[];
  columns: Option[];
  members: Option[];
  saving: boolean;
  comments: CommentRecord[];
  watching: boolean;
  onClose: () => void;
  onSave: (draft: IssueDraft) => Promise<void>;
  onAddTestCase: (input: Omit<TestCaseRecord, "id">) => Promise<void>;
  onUpdateTestStatus: (id: string, status: TestCaseRecord["status"]) => Promise<void>;
  onAddComment: (body: string) => Promise<void>;
  onToggleWatch: () => Promise<void>;
  onDelete: (() => Promise<void>) | null;
}) {
  const [draft, setDraft] = useState<IssueDraft>(() => issue ? { title: issue.title, description: issue.description, type: issue.type, priority: issue.priority, status: issue.status, assignee: issue.assignee, points: issue.points, parentId: issue.parentId ?? "", dueDate: issue.dueDate ? issue.dueDate.slice(0, 10) : "" } : { title: "", description: "", type: "TASK", priority: "MEDIUM", status: columns[0]?.id ?? "BACKLOG", assignee: members[0]?.initials ?? "", points: 0, parentId: "", dueDate: "" });
  const [testOpen, setTestOpen] = useState(false);
  const [testTitle, setTestTitle] = useState("");
  const [preconditions, setPreconditions] = useState("");
  const [steps, setSteps] = useState("");
  const [expected, setExpected] = useState("");
  const [comment, setComment] = useState("");
  const requiredParentType = draft.type === "STORY" ? "EPIC" : draft.type === "TASK" ? "STORY" : draft.type === "BUG" ? "TASK" : null;
  const parentOptions = requiredParentType ? issues.filter((candidate) => candidate.type === requiredParentType && candidate.id !== issue?.id) : [];

  async function submit(event: FormEvent) { event.preventDefault(); await onSave(draft); }
  async function addTestCase(event: FormEvent) {
    event.preventDefault();
    const parsedSteps = steps.split("\n").map((step) => step.trim()).filter(Boolean);
    if (!testTitle.trim() || !expected.trim() || !parsedSteps.length) return;
    await onAddTestCase({ title: testTitle.trim(), preconditions: preconditions.trim(), steps: parsedSteps, expectedResult: expected.trim(), status: "DRAFT" });
    setTestTitle(""); setPreconditions(""); setSteps(""); setExpected(""); setTestOpen(false);
  }
  async function addComment(event: FormEvent) { event.preventDefault(); if (!comment.trim()) return; await onAddComment(comment.trim()); setComment(""); }

  return <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#07130d]/55 p-4 backdrop-blur-sm" onMouseDown={onClose}>
    <div onMouseDown={(event) => event.stopPropagation()} className="my-5 w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b px-6 py-4"><div><div className="text-xs font-bold uppercase tracking-widest text-[#167a51]">{issue ? issue.key : "New issue"}</div><h2 className="mt-1 text-xl font-bold">{issue ? "Edit issue" : "Create issue"}</h2></div><button onClick={onClose} aria-label="Close issue dialog" className="rounded-lg p-2 text-slate-500 hover:bg-[#edf5f0]">✕</button></div>
      <div className={`grid ${issue ? "lg:grid-cols-[1.2fr_.8fr]" : ""}`}>
        <form onSubmit={submit} className="p-6">
          <label className="text-xs font-bold text-slate-600">Summary</label><input required minLength={3} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className="mt-2 w-full rounded-xl border px-4 py-3 outline-none focus:border-[#168156] focus:ring-2 focus:ring-[#168156]/10" placeholder="What needs to be done?" />
          <label className="mt-5 block text-xs font-bold text-slate-600">Description</label><textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className="mt-2 h-28 w-full resize-none rounded-xl border px-4 py-3 outline-none focus:border-[#168156]" placeholder="Add context and acceptance criteria…" />
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Issue type"><select aria-label="Issue type" value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value, parentId: "" })}><option value="STORY">Story</option><option value="TASK">Task</option><option value="BUG">Bug</option><option value="EPIC">Epic</option></select></Field>
            <Field label="Status"><select aria-label="Issue status" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })}>{columns.map((column) => <option key={column.id} value={column.id}>{column.name}</option>)}</select></Field>
            <Field label="Priority"><select aria-label="Issue priority" value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value })}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="URGENT">Urgent</option></select></Field>
            <Field label="Assignee"><select aria-label="Issue assignee" value={draft.assignee} onChange={(e) => setDraft({ ...draft, assignee: e.target.value })}><option value="">Unassigned</option>{members.map((member) => <option key={member.id} value={member.initials}>{member.name}</option>)}</select></Field>
            <Field label="Story points"><input aria-label="Story points" type="number" min="0" max="100" value={draft.points} onChange={(e) => setDraft({ ...draft, points: Number(e.target.value) })} /></Field>
            <Field label={requiredParentType ? `Parent ${requiredParentType.toLowerCase()}` : "Parent issue"}><select aria-label="Parent issue" value={draft.parentId} disabled={!requiredParentType} onChange={(e) => setDraft({ ...draft, parentId: e.target.value })}><option value="">{requiredParentType ? `No parent ${requiredParentType.toLowerCase()}` : "Epic is top-level"}</option>{parentOptions.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.key} · {candidate.title}</option>)}</select></Field>
            <Field label="Deadline"><input aria-label="Task deadline" type="date" value={draft.dueDate} onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })} /></Field>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-500">Hierarchy: Epic → Story → Task → Bug. A parent cannot move to Done until all of its direct child issues are complete.</p>
          <div className="mt-7 flex justify-between"><div>{onDelete && <button type="button" onClick={onDelete} className="rounded-xl px-4 py-3 text-sm font-bold text-[#19251e] hover:bg-[#edf3ef]">Delete issue</button>}</div><div className="flex gap-2"><button type="button" onClick={onClose} className="rounded-xl px-5 py-3 text-sm font-semibold">Cancel</button><button disabled={saving} className="rounded-xl bg-[#177a50] px-5 py-3 text-sm font-bold text-white hover:bg-[#105f3e] disabled:opacity-60">{saving ? "Saving…" : issue ? "Save changes" : "Create issue"}</button></div></div>
        </form>

        {issue && <aside className="border-t bg-[#f5f8f6] p-6 lg:border-l lg:border-t-0"><div className="mb-4 flex items-center justify-between rounded-xl border bg-white p-3"><div><h3 className="text-sm font-bold">Issue updates</h3><p className="mt-0.5 text-xs text-slate-500">Get notified when teammates make changes</p></div><button type="button" onClick={onToggleWatch} className={`rounded-lg px-3 py-2 text-xs font-bold ${watching ? "bg-[#177a50] text-white" : "border text-[#14734b]"}`}>{watching ? "Watching" : "Watch"}</button></div>{Boolean(issue.childTotal) && <div className="mb-4 rounded-xl border border-[#cfe2d7] bg-white p-4"><div className="flex items-center justify-between"><div><h3 className="text-sm font-bold">Child issue progress</h3><p className="mt-0.5 text-xs text-slate-500">Updates automatically when child work reaches Done</p></div><b className="text-sm text-[#16734d]">{issue.childDone ?? 0}/{issue.childTotal}</b></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-[#e4ebe7]"><div className="h-full rounded-full bg-[#19875a]" style={{ width: `${Math.round(((issue.childDone ?? 0) / Math.max(issue.childTotal ?? 0, 1)) * 100)}%` }} /></div></div>}<div className="flex items-center justify-between"><div><h3 className="font-bold">Test cases</h3><p className="mt-1 text-xs text-slate-500">QA coverage linked to this issue</p></div><button onClick={() => setTestOpen(!testOpen)} className="rounded-lg border bg-white px-3 py-2 text-xs font-bold text-[#14734b]">＋ Test case</button></div>
          {testOpen && <form onSubmit={addTestCase} className="mt-4 space-y-3 rounded-xl border bg-white p-4"><input required value={testTitle} onChange={(e) => setTestTitle(e.target.value)} className="w-full rounded-lg border px-3 py-2 text-sm" placeholder="Test case title" /><textarea value={preconditions} onChange={(e) => setPreconditions(e.target.value)} className="h-16 w-full resize-none rounded-lg border px-3 py-2 text-sm" placeholder="Preconditions (optional)" /><textarea required value={steps} onChange={(e) => setSteps(e.target.value)} className="h-24 w-full resize-none rounded-lg border px-3 py-2 text-sm" placeholder={"Steps — one per line\nOpen checkout\nSubmit payment"} /><textarea required value={expected} onChange={(e) => setExpected(e.target.value)} className="h-16 w-full resize-none rounded-lg border px-3 py-2 text-sm" placeholder="Expected result" /><button className="w-full rounded-lg bg-[#10251b] py-2 text-xs font-bold text-white">Add test case</button></form>}
          <div className="mt-4 space-y-3">{(issue.testCases ?? []).map((testCase) => <div key={testCase.id} className="rounded-xl border bg-white p-4"><div className="flex gap-3"><span className="text-emerald-500">✓</span><div className="min-w-0 flex-1"><h4 className="text-sm font-bold">{testCase.title}</h4><div className="mt-2 text-xs text-slate-500">{testCase.steps.length} steps · Expected: {testCase.expectedResult}</div></div></div><select aria-label={`Test status for ${testCase.title}`} value={testCase.status} onChange={(e) => onUpdateTestStatus(testCase.id, e.target.value as TestCaseRecord["status"])} className={`mt-3 w-full rounded-lg border px-2 py-2 text-xs font-bold ${statusColor(testCase.status)}`}><option value="DRAFT">Draft</option><option value="READY">Ready</option><option value="PASSED">Passed</option><option value="FAILED">Failed</option><option value="BLOCKED">Blocked</option></select></div>)}{!issue.testCases?.length && <div className="rounded-xl border border-dashed p-6 text-center text-xs text-slate-400">No test cases yet. Add acceptance coverage before moving this issue to Done.</div>}</div><div className="mt-6 border-t pt-5"><h3 className="font-bold">Comments</h3><div className="mt-3 max-h-48 space-y-2 overflow-y-auto">{comments.map((item) => <div key={item.id} className="rounded-xl border bg-white p-3"><div className="text-xs font-bold text-[#176f4a]">{item.author.name}</div><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{item.body}</p></div>)}{comments.length === 0 && <p className="py-3 text-center text-xs text-slate-400">No comments yet.</p>}</div><form onSubmit={addComment} className="mt-3"><textarea value={comment} onChange={(event) => setComment(event.target.value)} className="h-20 w-full resize-none rounded-xl border bg-white p-3 text-sm outline-none focus:border-[#168156]" placeholder="Add a comment…" /><button className="mt-2 w-full rounded-lg bg-[#10251b] py-2 text-xs font-bold text-white">Comment</button></form></div>
        </aside>}
      </div>
    </div>
  </div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="text-xs font-bold text-slate-600">{label}<span className="mt-2 block [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:px-3 [&_input]:py-2.5 [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:bg-white [&_select]:px-3 [&_select]:py-2.5 [&_select]:font-normal">{children}</span></label>; }
function statusColor(status: TestCaseRecord["status"]) { return status === "PASSED" ? "bg-[#e5f5ec] text-[#12643f]" : status === "FAILED" ? "bg-[#e8ece9] text-[#111a16]" : status === "BLOCKED" ? "bg-[#edf4ef] text-[#426652]" : "bg-white text-[#58675e]"; }
