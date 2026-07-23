"use client";

import { useMemo, useState } from "react";

type TimelineIssue = {
  id: string; key: string; title: string; description: string; status: string; points: number; assignee: string;
  type: string; priority: string; comments: number; version?: number; createdAt?: string; dueDate?: string | null;
  parentId?: string | null; childTotal?: number; childDone?: number;
  testCases?: Array<{ id: string; title: string; preconditions: string; steps: string[]; expectedResult: string; status: "DRAFT" | "READY" | "PASSED" | "FAILED" | "BLOCKED" }>;
};

type TimelineBoard = {
  project: { id: string; key: string; name: string; description: string };
  sprint: { name: string; number: number; endsLabel: string; startsAt?: string; endsAt?: string; completedPoints: number; totalPoints: number };
};

const DAY_MS = 86_400_000;

export function TimelineView({ board, issues, onEdit, onAdd }: { board: TimelineBoard; issues: TimelineIssue[]; onEdit: (issue: TimelineIssue) => void; onAdd: () => void }) {
  const [timelineQuery, setTimelineQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [zoom, setZoom] = useState("COMFORTABLE");
  const today = useMemo(() => new Date(), []);
  const monthWidth = zoom === "COMPACT" ? 125 : zoom === "EXPANDED" ? 210 : 165;
  const workWidth = 300;
  const timelineStart = useMemo(() => new Date(today.getFullYear(), today.getMonth() - 1, 1), [today]);
  const months = useMemo(() => Array.from({ length: 8 }, (_, index) => new Date(timelineStart.getFullYear(), timelineStart.getMonth() + index, 1)), [timelineStart]);
  const timelineWidth = months.length * monthWidth;

  function dateToX(value: Date) {
    const monthIndex = (value.getFullYear() - timelineStart.getFullYear()) * 12 + value.getMonth() - timelineStart.getMonth();
    const daysInMonth = new Date(value.getFullYear(), value.getMonth() + 1, 0).getDate();
    return Math.max(0, Math.min(timelineWidth, monthIndex * monthWidth + ((value.getDate() - 1) / daysInMonth) * monthWidth));
  }

  const filtered = issues.filter((issue) => {
    const matchesSearch = `${issue.key} ${issue.title} ${issue.assignee}`.toLowerCase().includes(timelineQuery.toLowerCase());
    const matchesStatus = statusFilter === "ALL" || statusFilter === "OPEN" && issue.status !== "DONE" || statusFilter === "ACTIVE" && (issue.status === "IN_PROGRESS" || issue.status === "IN_REVIEW") || statusFilter === "DONE" && issue.status === "DONE";
    return matchesSearch && matchesStatus;
  });
  const hierarchyOrdered = (() => {
    const included = new Set(filtered.map((issue) => issue.id));
    const children = new Map<string, TimelineIssue[]>();
    for (const issue of filtered) {
      const key = issue.parentId && included.has(issue.parentId) ? issue.parentId : "ROOT";
      children.set(key, [...(children.get(key) ?? []), issue]);
    }
    const ordered: TimelineIssue[] = [];
    const seen = new Set<string>();
    function visit(issue: TimelineIssue) { if (seen.has(issue.id)) return; seen.add(issue.id); ordered.push(issue); for (const child of children.get(issue.id) ?? []) visit(child); }
    for (const root of children.get("ROOT") ?? []) visit(root);
    for (const issue of filtered) visit(issue);
    return ordered;
  })();
  const displayed = hierarchyOrdered.slice(0, 28);
  const todayX = dateToX(today);
  const sprintStart = board.sprint.startsAt ? new Date(board.sprint.startsAt) : new Date(today.getFullYear(), today.getMonth(), Math.max(1, today.getDate() - 7));
  const sprintEnd = board.sprint.endsAt ? new Date(board.sprint.endsAt) : new Date(today.getFullYear(), today.getMonth(), today.getDate() + 14);
  const sprintLeft = dateToX(sprintStart);
  const sprintWidth = Math.max(65, dateToX(sprintEnd) - sprintLeft);
  const gridStyle = { backgroundImage: "linear-gradient(to right, #e1e6e3 1px, transparent 1px)", backgroundSize: `${monthWidth}px 100%` };

  function scheduleFor(issue: TimelineIssue, index: number) {
    const issueNumber = Number(issue.key.split("-").at(-1)) || index + 1;
    const durationDays = issue.dueDate && issue.createdAt ? Math.max(1, Math.ceil((new Date(issue.dueDate).getTime() - new Date(issue.createdAt).getTime()) / DAY_MS)) : Math.max(5, issue.points * 3 + (issue.type === "EPIC" ? 12 : issue.type === "STORY" ? 4 : 2));
    const available = Math.max(80, timelineWidth - durationDays * (monthWidth / 30) - 30);
    const left = issue.dueDate && issue.createdAt ? dateToX(new Date(issue.createdAt)) : 18 + ((issueNumber * 41 + (issue.status === "DONE" ? 0 : issue.status === "IN_PROGRESS" ? 95 : 165)) % available);
    const width = Math.max(62, Math.min(durationDays * (monthWidth / 30), timelineWidth - left - 12));
    return { left, width, durationDays, estimated: !issue.dueDate };
  }

  function depthFor(issue: TimelineIssue) {
    const byId = new Map(issues.map((item) => [item.id, item]));
    let depth = 0; let cursor = issue.parentId; const seen = new Set<string>();
    while (cursor && depth < 3 && !seen.has(cursor)) { seen.add(cursor); depth += 1; cursor = byId.get(cursor)?.parentId; }
    return depth;
  }

  return <section className="overflow-hidden rounded-xl border border-[#dce4df] bg-white shadow-[0_1px_2px_rgba(16,42,27,.03)]">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e7e4] px-4 py-3">
      <div><div className="text-xs font-bold uppercase tracking-[.13em] text-[#178055]">Planning timeline</div><p className="mt-0.5 text-[11px] text-slate-500">Bars show the expected number of days from start to completion. Issues without a due date use a points-based estimate.</p></div>
      <div className="flex flex-wrap items-center gap-2"><label className="flex items-center gap-2 rounded-lg border border-[#d5ded8] bg-white px-3 py-2"><span className="text-xs text-slate-400">⌕</span><input aria-label="Search timeline" value={timelineQuery} onChange={(event) => setTimelineQuery(event.target.value)} placeholder="Search timeline" className="w-36 bg-transparent text-xs outline-none" /></label><select aria-label="Timeline status category" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-[#d5ded8] bg-white px-3 py-2 text-xs font-semibold text-[#52645a]"><option value="ALL">All statuses</option><option value="OPEN">Open work</option><option value="ACTIVE">In progress</option><option value="DONE">Completed</option></select><select aria-label="Timeline zoom" value={zoom} onChange={(event) => setZoom(event.target.value)} className="rounded-lg border border-[#d5ded8] bg-white px-3 py-2 text-xs font-semibold text-[#52645a]"><option value="COMPACT">Compact</option><option value="COMFORTABLE">Months</option><option value="EXPANDED">Expanded</option></select><button type="button" onClick={onAdd} className="rounded-lg bg-[#177a50] px-3 py-2 text-xs font-bold text-white">＋ Add work</button></div>
    </header>

    <div className="max-h-[690px] overflow-auto">
      <div className="relative" style={{ width: workWidth + timelineWidth }}>
        <div className="sticky top-0 z-30 flex h-10 border-b border-[#dce2de] bg-[#f7f8f8]">
          <div className="sticky left-0 z-40 flex shrink-0 items-center border-r border-[#d7ded9] bg-[#f7f8f8] px-4 text-[11px] font-bold text-[#4e5e55]" style={{ width: workWidth }}>Work <span className="ml-auto font-normal text-slate-400">{filtered.length} items</span></div>
          <div className="flex" style={{ width: timelineWidth }}>{months.map((month) => <div key={month.toISOString()} className="grid place-items-center border-r border-[#dce2de] text-[10px] font-bold text-[#6d7972]" style={{ width: monthWidth }}>{month.toLocaleDateString(undefined, { month: "long", year: month.getMonth() === 0 ? "2-digit" : undefined })}</div>)}</div>
        </div>

        <div className="relative">
          {todayX >= 0 && todayX <= timelineWidth && <div className="pointer-events-none absolute bottom-0 top-0 z-20 w-px bg-[#168156]" style={{ left: workWidth + todayX }}><span className="absolute -left-5 top-1 rounded-full bg-[#168156] px-2 py-0.5 text-[8px] font-bold text-white">Today</span></div>}
          <div className="flex h-8 border-b border-[#e5e9e7] bg-[#fafbfa]"><div className="sticky left-0 z-10 flex shrink-0 items-center border-r border-[#dce3df] bg-[#fafbfa] px-4 text-[10px] font-bold uppercase tracking-wider text-[#718078]" style={{ width: workWidth }}>Sprint</div><div style={{ width: timelineWidth, ...gridStyle }} /></div>
          <div className="flex h-12 border-b border-[#dfe5e1] bg-[#f2f4f3]"><div className="sticky left-0 z-10 flex shrink-0 items-center gap-3 border-r border-[#d5ddd8] bg-[#f2f4f3] px-4" style={{ width: workWidth }}><span className="grid size-7 place-items-center rounded-lg bg-[#dceee4] text-xs text-[#16734d]">⚡</span><span className="min-w-0"><b className="block truncate text-xs">{board.sprint.name}</b><span className="text-[9px] text-slate-400">Sprint {String(board.sprint.number).padStart(2, "0")} · {board.sprint.endsLabel}</span></span></div><div className="relative" style={{ width: timelineWidth, ...gridStyle }}><div className="absolute top-2.5 h-7 rounded-md border border-[#285c42] bg-[#153d2b] px-3 text-[10px] font-bold leading-7 text-white shadow-sm" style={{ left: sprintLeft, width: sprintWidth }} title={`${Math.max(1, Math.ceil((sprintEnd.getTime() - sprintStart.getTime()) / DAY_MS))} days`}><span className="block truncate">{board.sprint.name}</span></div></div></div>
          <div className="flex h-8 border-b border-[#e5e9e7] bg-[#fafbfa]"><div className="sticky left-0 z-10 flex shrink-0 items-center border-r border-[#dce3df] bg-[#fafbfa] px-4 text-[10px] font-bold uppercase tracking-wider text-[#718078]" style={{ width: workWidth }}>Scheduled work</div><div style={{ width: timelineWidth, ...gridStyle }} /></div>

          {displayed.map((issue, index) => { const schedule = scheduleFor(issue, index); const depth = depthFor(issue); return <div key={issue.id} className="group flex h-13 border-b border-[#edf0ee] hover:bg-[#f8fbf9]"><button type="button" onClick={() => onEdit(issue)} className="sticky left-0 z-10 flex shrink-0 items-center gap-3 border-r border-[#e0e6e2] bg-white pr-4 text-left group-hover:bg-[#f8fbf9]" style={{ width: workWidth, paddingLeft: 16 + depth * 20 }}><span className={`grid size-7 shrink-0 place-items-center rounded-md text-[10px] font-black ${issue.type === "BUG" ? "bg-[#ecefed] text-[#17231c]" : "bg-[#e3f2e9] text-[#16734d]"}`}>{issue.type === "BUG" ? "●" : issue.type === "TASK" ? "✓" : issue.type === "EPIC" ? "◇" : "◆"}</span><span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-semibold">{issue.title}</span><span className="mt-0.5 flex gap-2 text-[9px] text-slate-400"><b className="text-[#16734d]">{issue.key}</b><span>{issue.assignee}</span>{Boolean(issue.childTotal) ? <span className="font-bold text-[#4f765f]">{issue.childDone ?? 0}/{issue.childTotal} done</span> : <span>{issue.points} pts</span>}{issue.dueDate && <span>Due {new Date(issue.dueDate).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>}</span></span></button><div className="relative" style={{ width: timelineWidth, ...gridStyle }}><button type="button" onClick={() => onEdit(issue)} title={`${schedule.estimated ? "Estimated" : "Scheduled"}: ${schedule.durationDays} days${issue.dueDate ? ` · deadline ${new Date(issue.dueDate).toLocaleDateString()}` : ""}`} className={`absolute top-2.5 flex h-8 items-center rounded-md px-2.5 text-left text-[9px] font-bold shadow-sm transition hover:-translate-y-px hover:shadow-md ${issue.status === "DONE" ? "bg-[#2b8c61] text-white" : issue.status === "IN_PROGRESS" || issue.status === "IN_REVIEW" ? "border border-[#4c8e6b] bg-[#dcefe4] text-[#174f35]" : "border border-[#a9bbb0] bg-white text-[#40554a]"}`} style={{ left: schedule.left, width: schedule.width }}><span className="min-w-0 flex-1 truncate">{issue.key}</span><span className="ml-2 shrink-0 opacity-70">{schedule.durationDays}d{schedule.estimated ? "*" : ""}</span></button></div></div>; })}
          {displayed.length === 0 && <div className="grid h-44 place-items-center text-center"><div><div className="text-2xl text-[#5aa67c]">◇</div><div className="mt-2 text-sm font-bold">No timeline items match</div><p className="mt-1 text-xs text-slate-400">Change the search or status category.</p></div></div>}
          {filtered.length > displayed.length && <div className="flex h-10 items-center border-t bg-[#fafbfa] px-4 text-[10px] text-slate-400">Showing {displayed.length} of {filtered.length} items. Use timeline search to narrow the plan.</div>}
        </div>
      </div>
    </div>
    <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e9e7] bg-[#fafbfa] px-4 py-2 text-[9px] text-slate-400"><span>* Estimated duration uses issue points until explicit dates are supplied.</span><span className="flex items-center gap-3"><span>□ Planned</span><span className="text-[#4c8e6b]">■ Active</span><span className="text-[#2b8c61]">■ Completed</span></span></footer>
  </section>;
}
