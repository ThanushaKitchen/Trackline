"use client";

import { useEffect, useMemo, useState } from "react";
import { demoBoard } from "@/lib/demo-data";
import { IssueDialog, type CommentRecord, type IssueDraft, type TestCaseRecord } from "@/components/issue-dialog";
import { WorkspaceDialog, type WorkspaceOrganization } from "@/components/workspace-dialog";
import { TimelineView } from "@/components/timeline-view";

type Member = { id: string; name: string; initials: string; color: string };
type Column = { id: string; dbId?: string; name: string; color: string };
type Issue = { id: string; key: string; title: string; description: string; status: string; points: number; assignee: string; type: string; priority: string; comments: number; version?: number; createdAt?: string; dueDate?: string | null; parentId?: string | null; childTotal?: number; childDone?: number; testCases?: TestCaseRecord[] };
type Board = {
  organization: { id?: string; name: string; subtitle: string };
  project: { id: string; key: string; name: string; description: string };
  sprint: { name: string; number: number; endsLabel: string; startsAt?: string; endsAt?: string; completedPoints: number; totalPoints: number };
  members: Member[]; columns: Column[]; issues: Issue[];
};
type SignedInUser = { id: string; name: string; email: string; jobTitle?: string | null; avatarUrl: string | null; onboardingCompleted?: boolean };
type ActivityEntry = { id: string; action: string; createdAt: string; actor: { name: string } | null; issue: { id: string; number: number; title: string; project: { key: string } } | null };
type NotificationEntry = { id: string; title: string; body: string; readAt: string | null; createdAt: string; issue: { id: string; number: number; title: string; project: { key: string } } | null };
type AppView = "Dashboard" | "Board" | "List" | "Timeline" | "Projects" | "My work" | "Team workload" | "Search" | "Help";

const fallback = demoBoard as unknown as Board;
const pageLoadedAt = new Date().getTime();
const avatarColors: Record<string, string> = { MC: "bg-[#17724c]", LH: "bg-[#245c47]", NR: "bg-[#2f8f64]", OD: "bg-[#0f3d2c]", DK: "bg-[#111a16]", ME: "bg-[#14945f]" };

function isBoard(value: unknown): value is Board {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Board>;
  return Boolean(candidate.organization && candidate.project && candidate.sprint) &&
    Array.isArray(candidate.members) && Array.isArray(candidate.columns) && Array.isArray(candidate.issues);
}

function readSavedBoard(): Board | null {
  const saved = window.localStorage.getItem("trackline-demo-board");
  if (!saved) return null;
  try {
    const parsed: unknown = JSON.parse(saved);
    if (isBoard(parsed)) return parsed;
  } catch {
    // Ignore corrupt demo data and replace it with the bundled fallback.
  }
  window.localStorage.removeItem("trackline-demo-board");
  return null;
}

export default function Home() {
  const [board, setBoard] = useState<Board>(fallback);
  const [source, setSource] = useState<"loading" | "postgres" | "fallback">("loading");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIssue, setEditingIssue] = useState<Issue | null>(null);
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState<AppView>("Dashboard");
  const [assigneeFilter, setAssigneeFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [notice, setNotice] = useState("");
  const [signedInUser, setSignedInUser] = useState<SignedInUser>({ id: "demo-user", name: "Dheeraj K", email: "demo@trackline.dev", jobTitle: "Project owner", avatarUrl: null });
  const [drawer, setDrawer] = useState<"activity" | "notifications" | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [notifications, setNotifications] = useState<NotificationEntry[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [watching, setWatching] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [organizations, setOrganizations] = useState<WorkspaceOrganization[]>([]);

  async function loadBoard(projectId?: string) {
    const targetProjectId = projectId ?? board.project.id;
    const response = await fetch(`/api/demo?projectId=${encodeURIComponent(targetProjectId)}`, { cache: "no-store" });
    if (response.status === 401) {
      window.location.assign(`/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    if (!response.ok) throw new Error("Board data is unavailable");
    const result = await response.json();
    if (!isBoard(result.data)) throw new Error("Board data is incomplete");
    const saved = result.source === "fallback" ? readSavedBoard() : null;
    setBoard(saved ?? result.data);
    setSource(result.source === "postgres" ? "postgres" : "fallback");
  }

  useEffect(() => {
    const rememberedProjectId = window.localStorage.getItem("trackline-active-project-id");
    const boardUrl = rememberedProjectId ? `/api/demo?projectId=${encodeURIComponent(rememberedProjectId)}` : "/api/demo";
    void fetch(boardUrl, { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.assign(`/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`);
          return;
        }
        if (!response.ok && rememberedProjectId) {
          window.localStorage.removeItem("trackline-active-project-id");
          return fetch("/api/demo", { cache: "no-store" });
        }
        return response;
      })
      .then(async (response) => {
        if (!response || !response.ok) throw new Error("Board data is unavailable");
        const result = await response.json();
        if (!isBoard(result.data)) throw new Error("Board data is incomplete");
        const saved = result.source === "fallback" ? readSavedBoard() : null;
        setBoard(saved ?? result.data);
        setSource(result.source === "postgres" ? "postgres" : "fallback");
      })
      .catch(() => setSource("fallback"));
  }, []);
  useEffect(() => { fetch("/api/auth/session").then((response) => response.ok ? response.json() : null).then((result) => { if (result?.data && !result.data.onboardingCompleted) { window.location.assign("/onboarding"); return; } if (result?.data) setSignedInUser(result.data); }); }, []);
  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setView("Search");
        document.getElementById("trackline-global-search")?.focus();
      }
      if (event.key === "Escape" && document.activeElement?.id === "trackline-global-search") {
        setQuery("");
        (document.activeElement as HTMLElement).blur();
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);
  useEffect(() => { if (source === "postgres") void refreshNotifications(false); }, [source]);
  useEffect(() => { if (source === "postgres") void loadWorkspace(); }, [source]);
  useEffect(() => {
    if (view !== "Dashboard" || source === "loading") return;
    let cancelled = false;
    if (source !== "postgres") {
      const nextActivity = board.issues.slice(0, 12).map((issue, index) => ({ id: `dashboard-activity-${issue.id}`, action: index % 3 === 0 ? "issue.transitioned" : "issue.updated", createdAt: new Date(Date.now() - index * 3_600_000).toISOString(), actor: { name: signedInUser.name }, issue: { id: issue.id, number: Number(issue.key.split("-")[1]), title: issue.title, project: { key: board.project.key } } }));
      queueMicrotask(() => { if (!cancelled) setActivity(nextActivity); });
      return () => { cancelled = true; };
    }
    void fetch(`/api/activity?projectId=${encodeURIComponent(board.project.id)}`, { cache: "no-store" }).then(async (response) => { if (response.ok && !cancelled) setActivity((await response.json()).data); });
    return () => { cancelled = true; };
  }, [view, source, board.issues, board.project.id, board.project.key, signedInUser.name]);
  useEffect(() => {
    if (!modalOpen || !editingIssue) return;
    if (source !== "postgres") return;
    Promise.all([fetch(`/api/issues/${editingIssue.id}/comments`, { cache: "no-store" }), fetch(`/api/issues/${editingIssue.id}/watch`, { cache: "no-store" })])
      .then(async ([commentsResponse, watchResponse]) => { if (commentsResponse.ok) setComments((await commentsResponse.json()).data); if (watchResponse.ok) setWatching((await watchResponse.json()).watching); })
      .catch(() => setNotice("Could not load issue collaboration details."));
  }, [editingIssue, modalOpen, source]);
  useEffect(() => { if (source === "fallback") window.localStorage.setItem("trackline-demo-board", JSON.stringify(board)); }, [board, source]);
  const visible = useMemo(() => board.issues.filter((issue) =>
    `${issue.key} ${issue.title} ${issue.description}`.toLowerCase().includes(query.toLowerCase()) &&
    (assigneeFilter === "ALL" || issue.assignee === assigneeFilter) &&
    (typeFilter === "ALL" || issue.type === typeFilter),
  ), [board.issues, query, assigneeFilter, typeFilter]);
  const progress = Math.round((board.sprint.completedPoints / Math.max(board.sprint.totalPoints, 1)) * 100);

  async function moveIssue(id: string, status: string) {
    const previous = board;
    setBoard((current) => ({ ...current, issues: current.issues.map((issue) => issue.id === id ? { ...issue, status } : issue) }));
    setNotice("Issue moved successfully.");
    const issue = board.issues.find((item) => item.id === id);
    const column = board.columns.find((item) => item.id === status);
    if (source === "postgres" && issue?.version && column?.dbId) {
      const response = await fetch(`/api/issues/${id}/transition`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ statusId: column.dbId, version: issue.version }) });
      if (!response.ok) { const result = await response.json().catch(() => null); setBoard(previous); setNotice(result?.error ?? "Could not save that move. Check the database connection and try again."); } else await loadBoard(board.project.id);
    }
  }

  async function saveIssue(draft: IssueDraft) {
    setSaving(true);
    let saved = false;
    const column = board.columns.find((item) => item.id === draft.status);
    const assignee = board.members.find((item) => item.initials === draft.assignee);
    if (source === "postgres" && board.members[0]?.id) {
      const response = editingIssue
        ? await fetch(`/api/issues/${editingIssue.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...draft, parentId: draft.parentId || null, dueDate: draft.dueDate || null, statusId: column?.dbId, assigneeId: assignee?.id ?? null, version: editingIssue.version }) })
        : await fetch("/api/issues", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: board.project.id, title: draft.title, description: draft.description, type: draft.type, priority: draft.priority, points: draft.points, parentId: draft.parentId || null, dueDate: draft.dueDate || null, statusId: column?.dbId, assigneeId: assignee?.id ?? null }) });
      if (response.ok) { await loadBoard(board.project.id); saved = true; }
      else { const result = await response.json().catch(() => null); setNotice(result?.error ? `Could not save issue: ${result.error}` : "Could not save issue. Verify PostgreSQL and retry."); }
    } else {
      if (editingIssue) setBoard((current) => ({ ...current, issues: current.issues.map((issue) => issue.id === editingIssue.id ? { ...issue, ...draft } : issue) }));
      else {
        const number = Math.max(...board.issues.map((issue) => Number(issue.key.split("-")[1])), 27) + 1;
        setBoard((current) => ({ ...current, issues: [...current.issues, { id: `demo-${number}`, key: `TL-${number}`, ...draft, description: draft.description || "New issue ready for refinement.", comments: 0, testCases: [] }] }));
      }
      saved = true;
    }
    setSaving(false);
    if (saved) { setNotice(source === "postgres" ? "Issue saved in PostgreSQL." : "Issue saved in persistent demo storage."); setModalOpen(false); setEditingIssue(null); }
  }

  async function addTestCase(input: Omit<TestCaseRecord, "id">) {
    if (!editingIssue) return;
    let testCase: TestCaseRecord;
    if (source === "postgres") {
      const response = await fetch(`/api/issues/${editingIssue.id}/test-cases`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      if (!response.ok) { setNotice("Could not add test case."); return; }
      testCase = (await response.json()).data;
    } else testCase = { ...input, id: `tc-${Date.now()}` };
    const updated = { ...editingIssue, testCases: [...(editingIssue.testCases ?? []), testCase] };
    setEditingIssue(updated); setBoard((current) => ({ ...current, issues: current.issues.map((issue) => issue.id === updated.id ? updated : issue) })); setNotice("Test case linked to issue.");
  }

  async function updateTestStatus(id: string, status: TestCaseRecord["status"]) {
    if (!editingIssue) return;
    if (source === "postgres") {
      const response = await fetch(`/api/test-cases/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      if (!response.ok) { setNotice("Could not update test result."); return; }
    }
    const updated = { ...editingIssue, testCases: editingIssue.testCases?.map((testCase) => testCase.id === id ? { ...testCase, status } : testCase) };
    setEditingIssue(updated); setBoard((current) => ({ ...current, issues: current.issues.map((issue) => issue.id === updated.id ? updated : issue) })); setNotice(`Test marked ${status.toLowerCase()}.`);
  }

  async function addComment(body: string) {
    if (!editingIssue) return;
    let record: CommentRecord;
    if (source === "postgres") {
      const response = await fetch(`/api/issues/${editingIssue.id}/comments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
      if (!response.ok) { setNotice("Could not add comment."); return; }
      record = (await response.json()).data;
    } else record = { id: `comment-${Date.now()}`, body, createdAt: new Date().toISOString(), author: { name: signedInUser.name } };
    setComments((items) => [...items, record]);
    setBoard((current) => ({ ...current, issues: current.issues.map((issue) => issue.id === editingIssue.id ? { ...issue, comments: issue.comments + 1 } : issue) }));
    setWatching(true); setNotice("Comment added and issue watch enabled.");
  }

  async function toggleWatch() {
    if (!editingIssue) return;
    const next = !watching;
    if (source === "postgres") {
      const response = await fetch(`/api/issues/${editingIssue.id}/watch`, { method: next ? "PUT" : "DELETE" });
      if (!response.ok) { setNotice("Could not update issue watch."); return; }
    }
    setWatching(next); setNotice(next ? "You are watching this issue." : "Issue watch removed.");
  }

  async function deleteIssue() {
    if (!editingIssue) return;
    if (source === "postgres") {
      const response = await fetch(`/api/issues/${editingIssue.id}`, { method: "DELETE" });
      if (!response.ok) { setNotice("Could not delete issue."); return; }
    }
    setBoard((current) => ({ ...current, issues: current.issues.filter((issue) => issue.id !== editingIssue.id) })); setEditingIssue(null); setModalOpen(false); setNotice("Issue deleted.");
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/login");
  }

  async function loadWorkspace() {
    const response = await fetch("/api/organizations", { cache: "no-store" });
    if (!response.ok) return;
    setOrganizations((await response.json()).data);
  }

  async function selectProject(projectId: string) { try { await loadBoard(projectId); window.localStorage.setItem("trackline-active-project-id", projectId); setView("Board"); setWorkspaceOpen(false); } catch { setNotice("That project could not be opened. Refresh the project list and try again."); } }

  async function refreshNotifications(showDrawer = true) {
    if (showDrawer) { setDrawer("notifications"); setDrawerLoading(true); }
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) throw new Error("Notifications are unavailable");
      const result = await response.json();
      setNotifications(result.data); setUnreadNotifications(result.unread);
    } catch {
      if (showDrawer) setNotice("Notifications need the latest database migration and a running background worker.");
    } finally { if (showDrawer) setDrawerLoading(false); }
  }

  async function loadActivityFeed() {
    if (source !== "postgres") {
      setActivity(board.issues.slice(0, 12).map((issue, index) => ({ id: `dashboard-activity-${issue.id}`, action: index % 3 === 0 ? "issue.transitioned" : "issue.updated", createdAt: new Date(Date.now() - index * 3_600_000).toISOString(), actor: { name: signedInUser.name }, issue: { id: issue.id, number: Number(issue.key.split("-")[1]), title: issue.title, project: { key: board.project.key } } })));
      return;
    }
    const response = await fetch(`/api/activity?projectId=${encodeURIComponent(board.project.id)}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Activity is unavailable");
    setActivity((await response.json()).data);
  }

  async function openActivity() {
    setDrawer("activity"); setDrawerLoading(true);
    if (source !== "postgres") {
      setActivity(board.issues.slice(0, 12).map((issue, index) => ({ id: `demo-activity-${issue.id}`, action: index % 3 === 0 ? "issue.transitioned" : "issue.updated", createdAt: new Date(Date.now() - index * 3_600_000).toISOString(), actor: { name: signedInUser.name }, issue: { id: issue.id, number: Number(issue.key.split("-")[1]), title: issue.title, project: { key: board.project.key } } })));
      setDrawerLoading(false); return;
    }
    try {
      const response = await fetch(`/api/activity?projectId=${encodeURIComponent(board.project.id)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Activity is unavailable");
      setActivity((await response.json()).data);
    } catch { setNotice("Activity needs the latest database migration and a running background worker."); }
    finally { setDrawerLoading(false); }
  }

  async function refreshDashboard() {
    try { await Promise.all([loadBoard(board.project.id), loadActivityFeed()]); setNotice("Dashboard refreshed with the latest team data."); }
    catch { setNotice("Some dashboard data could not be refreshed."); }
  }

  async function markNotificationsRead() {
    if (source === "postgres") await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ all: true }) });
    const readAt = new Date().toISOString(); setNotifications((items) => items.map((item) => ({ ...item, readAt: item.readAt ?? readAt }))); setUnreadNotifications(0);
  }

  function openIssueFromDrawer(id: string) {
    const issue = board.issues.find((item) => item.id === id);
    if (!issue) return;
    setDrawer(null); openIssue(issue);
  }

  function openIssue(issue: Issue) { setComments([]); setWatching(false); setEditingIssue(issue); setModalOpen(true); }
  function closeIssue() { setModalOpen(false); setEditingIssue(null); setComments([]); setWatching(false); }

  const signedInInitials = signedInUser.name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className="flex min-h-screen bg-[#f7f8fa] text-[#17231c]">
      <Rail user={signedInUser} initials={signedInInitials} view={view} onDashboard={() => setView("Dashboard")} onWorkspace={() => setView("Board")} onSearch={() => setView("Search")} onRoadmap={() => setView("Timeline")} />
      <Sidebar board={board} organizations={organizations} view={view} myWorkCount={board.issues.filter((issue) => issue.assignee === signedInInitials).length} onDashboard={() => setView("Dashboard")} onProjects={() => setView("Projects")} onMyWork={() => setView("My work")} onTeamWorkload={() => setView("Team workload")} onActivity={openActivity} onHelp={() => setView("Help")} onSettings={() => setWorkspaceOpen(true)} onSelectProject={selectProject} />
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#dfe5e1] bg-white/95 px-4 backdrop-blur lg:px-8">
          <div className="mr-3 flex items-center gap-2 lg:hidden"><span className="grid size-9 place-items-center rounded-lg bg-[#177a50] font-black text-white">T</span><span className="hidden text-sm font-bold sm:block">Trackline</span></div>
          <label className="flex h-10 w-full max-w-[560px] items-center gap-3 rounded-lg border border-transparent bg-[#f2f4f3] px-3 text-[#637269] transition focus-within:border-[#78ad91] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#178558]/10"><span className="text-base">⌕</span><input id="trackline-global-search" value={query} onFocus={() => setView("Search")} onChange={(e) => setQuery(e.target.value)} className="w-full bg-transparent text-sm outline-none" placeholder="Search issues, projects, or people" /><kbd className="hidden rounded border border-[#d7e1db] bg-white px-2 py-0.5 text-[10px] sm:block">⌘ K</kbd></label>
          <div className="ml-3 flex items-center gap-2"><button type="button" aria-label="Open notifications" onClick={() => void refreshNotifications()} className="relative grid size-9 place-items-center rounded-lg text-xl text-[#55665c] hover:bg-[#edf5f0]">◇{unreadNotifications > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-[#177a50] px-1 text-[9px] font-bold text-white">{unreadNotifications}</span>}</button><div className="flex items-center gap-2 rounded-lg border border-[#d9e5de] bg-white py-1.5 pl-1.5 pr-2"><Avatar initials={signedInInitials} small /><div className="hidden text-left xl:block"><div className="max-w-32 truncate text-xs font-bold leading-tight text-[#15251c]">{signedInUser.name}</div><div className="mt-0.5 text-[10px] text-[#718078]">{signedInUser.jobTitle || "Project owner"}</div></div><button onClick={signOut} className="hidden rounded-md px-2 py-1 text-[10px] font-bold text-[#4e6658] hover:bg-[#edf5f0] sm:block">Sign out</button></div></div>
        </header>

        <main className="p-4 lg:p-7 xl:px-8">
          {view === "Dashboard" ? <EmployeeDashboard user={signedInUser} initials={signedInInitials} board={board} organizations={organizations} activity={activity} onEdit={openIssue} onOpenBoard={() => setView("Board")} onOpenProjects={() => setView("Projects")} onOpenMyWork={() => setView("My work")} onCreateIssue={() => { setEditingIssue(null); setModalOpen(true); }} onRefresh={refreshDashboard} /> : <>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div><div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#708078]"><button type="button" onClick={() => setView("Projects")} className="hover:text-[#167a51]">Projects</button><span>/</span><span>{board.project.key}</span><span>/</span><span className="text-[#26352d]">{view}</span></div><h1 className="text-3xl font-bold tracking-[-0.035em] lg:text-[38px]">{board.project.name}</h1><p className="mt-2 max-w-3xl text-sm text-[#68776e] lg:text-base">{board.project.description}</p></div>
            <div className="flex items-center gap-2"><button type="button" onClick={openActivity} className="rounded-lg border border-[#d7e2db] bg-white px-4 py-2.5 text-sm font-bold text-[#3c5045] hover:bg-[#f1f6f3]">◷ Activity</button><button onClick={() => { setEditingIssue(null); setModalOpen(true); }} className="rounded-lg bg-[#177a50] px-5 py-2.5 text-sm font-bold text-white shadow-[0_5px_14px_rgba(23,122,80,.2)] hover:bg-[#105f3e]">＋ Create issue</button></div>
          </div>

          <section className="mb-5 grid gap-5 rounded-xl border border-[#214333] bg-[#10251b] p-5 text-white shadow-[0_10px_24px_rgba(12,38,26,.12)] md:grid-cols-[1.3fr_1fr_auto] md:items-center">
            <div><div className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8fc3a7]">Sprint {String(board.sprint.number).padStart(2, "0")}</div><div className="mt-1 flex flex-wrap items-baseline gap-x-3"><h2 className="text-base font-bold">{board.sprint.name}</h2><p className="text-xs text-[#a9beb2]">{board.sprint.endsLabel} · {board.issues.length} issues</p></div></div>
            <div><div className="mb-2 flex justify-between text-[11px]"><span>{board.sprint.completedPoints} of {board.sprint.totalPoints} points</span><b>{progress}% complete</b></div><div className="h-1.5 overflow-hidden rounded-full bg-[#29493a]"><div className="h-full rounded-full bg-[#4ac68a] transition-all" style={{ width: `${progress}%` }} /></div></div>
            <div className="flex items-center"><div className="flex -space-x-2">{board.members.slice(0, 5).map((member) => <Avatar key={member.id} initials={member.initials} small />)}</div><button onClick={() => setWorkspaceOpen(true)} className="ml-3 rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-xs font-bold hover:bg-white/10">＋ Invite</button></div>
          </section>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e0e5e2] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,35,24,.03)]">
            <div className="flex gap-1 rounded-lg bg-[#f1f3f2] p-1">{(["Board", "List", "Timeline"] as AppView[]).map((item) => <button key={item} onClick={() => setView(item)} className={`rounded-md px-4 py-2 text-xs font-bold transition ${view === item ? "bg-white text-[#126944] shadow-sm" : "text-[#68766e] hover:text-[#26352d]"}`}>{item === "Board" ? "▦ " : item === "List" ? "☷ " : "↗ "}{item}</button>)}</div>
            <div className="flex flex-wrap gap-2"><select aria-label="Filter by teammate" value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} className="rounded-lg border border-[#d9e0dc] bg-white px-3 py-2 text-xs font-semibold text-slate-600"><option value="ALL">All teammates</option>{board.members.map((member) => <option key={member.id} value={member.initials}>{member.name}</option>)}</select><select aria-label="Filter by issue type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-lg border border-[#d9e0dc] bg-white px-3 py-2 text-xs font-semibold text-slate-600"><option value="ALL">All issue types</option><option value="STORY">Stories</option><option value="TASK">Tasks</option><option value="BUG">Bugs</option><option value="EPIC">Epics</option></select>{(assigneeFilter !== "ALL" || typeFilter !== "ALL") && <button onClick={() => { setAssigneeFilter("ALL"); setTypeFilter("ALL"); }} className="rounded-lg border border-[#d9e0dc] bg-white px-3 py-2 text-xs font-bold text-[#466053]">Clear filters</button>}</div>
          </div>

          {view === "Board" && <BoardView board={board} issues={visible} onMove={moveIssue} onAdd={() => { setEditingIssue(null); setModalOpen(true); }} onEdit={openIssue} />}
          {view === "List" && <IssueListView title="All project issues" description="A compact, sortable-style view of every issue in this project." issues={visible} onEdit={openIssue} />}
          {view === "Timeline" && <TimelineView board={board} issues={visible} onEdit={openIssue} onAdd={() => { setEditingIssue(null); setModalOpen(true); }} />}
          {view === "Projects" && <ProjectsView organizations={organizations} activeProjectId={board.project.id} onSelectProject={selectProject} onCreateProject={() => setWorkspaceOpen(true)} />}
          {view === "My work" && <MyWorkView issues={visible.filter((issue) => issue.assignee === signedInInitials)} onEdit={openIssue} />}
          {view === "Team workload" && <TeamWorkloadView board={board} issues={visible} onEdit={openIssue} />}
          {view === "Search" && <IssueListView title={query ? `Results for “${query}”` : "Search every issue"} description="Use the search box above to filter by issue key, title, or description." issues={visible} onEdit={openIssue} />}
          {view === "Help" && <HelpView />}
          </>}
          <div className="mt-4 text-right text-[11px] text-slate-400">{source === "postgres" ? "● Live PostgreSQL data" : source === "loading" ? "Connecting to data source…" : "● Demo fallback — add PostgreSQL credentials to persist changes"}</div>
        </main>
      </div>

      {notice && <button onClick={() => setNotice("")} className="fixed bottom-5 right-5 z-[60] max-w-sm rounded-xl bg-[#11271c] px-5 py-3 text-left text-sm font-semibold text-white shadow-xl">{notice}<span className="ml-3 text-white/60">✕</span></button>}

      {drawer && <WorkspaceDrawer mode={drawer} loading={drawerLoading} activity={activity} notifications={notifications} onClose={() => setDrawer(null)} onMarkRead={markNotificationsRead} onOpenIssue={openIssueFromDrawer} />}

      {workspaceOpen && <WorkspaceDialog organizations={organizations} activeProjectId={board.project.id} currentUserId={signedInUser.id} onClose={() => setWorkspaceOpen(false)} onChanged={loadWorkspace} onSelectProject={selectProject} />}

      {modalOpen && <IssueDialog issue={editingIssue} issues={board.issues} columns={board.columns} members={board.members} saving={saving} comments={comments} watching={watching} onClose={closeIssue} onSave={saveIssue} onAddTestCase={addTestCase} onUpdateTestStatus={updateTestStatus} onAddComment={addComment} onToggleWatch={toggleWatch} onDelete={editingIssue ? deleteIssue : null} />}
    </div>
  );
}

function Rail({ user, initials, view, onDashboard, onWorkspace, onSearch, onRoadmap }: { user: SignedInUser; initials: string; view: AppView; onDashboard: () => void; onWorkspace: () => void; onSearch: () => void; onRoadmap: () => void }) { return <aside aria-label="Global navigation" className="sticky top-0 hidden h-screen w-[156px] shrink-0 flex-col bg-[#0b1911] px-3 py-4 text-white md:flex"><div className="flex items-center gap-3 px-2"><div className="grid size-10 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#42c486] to-[#14764d] text-lg font-black shadow-lg shadow-black/10">T</div><div><div className="text-sm font-bold">Trackline</div><div className="text-[9px] uppercase tracking-wider text-white/45">Work management</div></div></div><nav className="mt-7 space-y-1"><RailItem icon="⌂" label="Dashboard" active={view === "Dashboard"} onClick={onDashboard} /><RailItem icon="▦" label="Workspace" active={["Board", "List"].includes(view)} onClick={onWorkspace} /><RailItem icon="⌕" label="Search" active={view === "Search"} onClick={onSearch} /><RailItem icon="↗" label="Timeline" active={view === "Timeline"} onClick={onRoadmap} /></nav><div className="mt-auto flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 p-2"><div className="grid size-8 shrink-0 place-items-center rounded-full border border-[#68c99b] text-[9px] font-bold">{initials}</div><div className="min-w-0"><div className="truncate text-[11px] font-bold">{user.name}</div><div className="truncate text-[9px] text-white/45">{user.jobTitle || "Project owner"}</div></div></div></aside>; }

function RailItem({ icon, label, active = false, onClick }: { icon: string; label: string; active?: boolean; onClick: () => void }) { return <button type="button" onClick={onClick} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition ${active ? "bg-white/12 text-white" : "text-white/60 hover:bg-white/7 hover:text-white"}`}><span className="grid w-4 place-items-center text-base">{icon}</span><span>{label}</span></button>; }

function Sidebar({ board, organizations, view, myWorkCount, onDashboard, onProjects, onMyWork, onTeamWorkload, onActivity, onHelp, onSettings, onSelectProject }: { board: Board; organizations: WorkspaceOrganization[]; view: AppView; myWorkCount: number; onDashboard: () => void; onProjects: () => void; onMyWork: () => void; onTeamWorkload: () => void; onActivity: () => void; onHelp: () => void; onSettings: () => void; onSelectProject: (projectId: string) => Promise<void> }) { const organization = organizations.find((item) => item.id === board.organization.id) ?? organizations.find((item) => item.projects.some((project) => project.id === board.project.id)); const projects = organization?.projects ?? [{ id: board.project.id, key: board.project.key, name: board.project.name, description: board.project.description }]; return <aside className="sticky top-0 hidden h-screen w-[250px] shrink-0 border-r border-[#dce6e0] bg-white p-5 lg:flex lg:flex-col"><button type="button" onClick={onSettings} className="flex items-center gap-3 border-b pb-5 text-left"><div className="grid size-11 place-items-center rounded-xl bg-[#177a50] font-bold text-white">{board.organization.name[0]}</div><div className="min-w-0"><b className="block truncate">{board.organization.name}</b><div className="text-sm text-slate-500">Organization settings</div></div><span className="ml-auto text-slate-500">⌄</span></button><NavLabel label="Workspace" /><NavItem active={view === "Dashboard"} icon="⌂" text="My dashboard" onClick={onDashboard} /><NavItem active={view === "Projects"} icon="▦" text="Projects" onClick={onProjects} /><NavItem active={view === "My work"} icon="◎" text="My work" badge={String(myWorkCount)} onClick={onMyWork} /><NavItem active={view === "Team workload"} icon="◉" text="Team workload" onClick={onTeamWorkload} /><NavItem icon="◷" text="Activity log" onClick={onActivity} /><div className="mt-7 flex items-center justify-between px-2"><span className="text-xs font-bold uppercase tracking-wider text-slate-400">Project switcher</span><button type="button" onClick={onSettings} aria-label="Create a project" className="font-bold text-slate-500">＋</button></div><div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto">{projects.map((project) => <button type="button" key={project.id} onClick={() => onSelectProject(project.id)} className={`flex w-full gap-3 rounded-xl p-3 text-left ${project.id === board.project.id ? "bg-[#e9f5ee]" : "hover:bg-[#f2f7f4]"}`}><div className={`grid size-10 shrink-0 place-items-center rounded-lg text-xs font-bold ${project.id === board.project.id ? "bg-[#cce9d9] text-[#126944]" : "bg-[#e8eeea] text-[#283d32]"}`}>{project.key.slice(0, 2)}</div><div className="min-w-0"><b className="block truncate text-sm">{project.name}</b><div className="text-xs text-slate-500">{project.id === board.project.id ? "Selected" : "Open project"}</div></div></button>)}</div><div className="mt-3 border-t pt-3"><NavItem active={view === "Help"} icon="?" text="Navigation guide" onClick={onHelp} /><NavItem icon="⚙" text="Workspace settings" onClick={onSettings} /></div></aside>; }
function NavLabel({ label }: { label: string }) { return <div className="mb-2 mt-7 px-2 text-xs font-bold uppercase tracking-wider text-slate-400">{label}</div>; }
function NavItem({ icon, text, badge, active, onClick }: { icon: string; text: string; badge?: string; active?: boolean; onClick?: () => void }) { return <button type="button" onClick={onClick} className={`mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm ${active ? "bg-[#e9f5ee] font-semibold text-[#175f40]" : "text-slate-600 hover:bg-[#f1f6f3]"}`}><span>{icon}</span><span>{text}</span>{badge && <span className="ml-auto">{badge}</span>}</button>; }

function BoardView({ board, issues, onMove, onAdd, onEdit }: { board: Board; issues: Issue[]; onMove: (id: string, status: string) => void; onAdd: () => void; onEdit: (issue: Issue) => void }) { return <div className="flex snap-x gap-3 overflow-x-auto pb-5">{board.columns.map((column) => { const items = issues.filter((issue) => issue.status === column.id); return <section key={column.id} onDragOver={(e) => e.preventDefault()} onDrop={(e) => onMove(e.dataTransfer.getData("issueId"), column.id)} className="min-h-[480px] w-[294px] shrink-0 snap-start rounded-xl border border-[#e3e7e4] bg-[#f0f2f1] p-2.5 2xl:min-w-[260px] 2xl:flex-1"><div className="mb-2 flex items-center px-1.5 py-1 text-[10px] font-bold uppercase tracking-[.1em] text-[#52645a]"><span className={`mr-2 size-2 rounded-full ${dotColor(column.color)}`} />{column.name}<span className="ml-2 rounded-full bg-[#dce3df] px-1.5 py-0.5">{items.length}</span><span className="ml-auto font-medium normal-case tracking-normal text-[#839087]">{items.reduce((sum, issue) => sum + issue.points, 0)} pts</span></div><div className="space-y-2">{items.map((issue) => <Card key={issue.id} issue={issue} onEdit={onEdit} />)}<button onClick={onAdd} className="w-full rounded-lg border border-dashed border-[#c4cec8] px-3 py-2.5 text-left text-xs font-semibold text-[#65756b] hover:border-[#7ba38b] hover:bg-white">＋ Create issue</button></div></section>; })}</div>; }
function dotColor(color: string) { return color === "green" ? "bg-[#15945e]" : color === "amber" ? "bg-[#75a88a]" : color === "purple" ? "bg-[#237a55]" : "bg-[#8a9990]"; }
function Card({ issue, onEdit }: { issue: Issue; onEdit: (issue: Issue) => void }) { const typeMeta = issue.type === "BUG" ? ["●", "Bug", "bg-[#eef0ef] text-[#17231c]"] : issue.type === "STORY" ? ["◆", "Story", "bg-[#e7f5ed] text-[#176b48]"] : issue.type === "EPIC" ? ["◇", "Epic", "bg-[#edf3ef] text-[#365d49]"] : ["✓", "Task", "bg-[#ecf5f0] text-[#237a55]"]; const overdue = Boolean(issue.dueDate && issue.status !== "DONE" && new Date(issue.dueDate).getTime() < pageLoadedAt); return <article draggable onDragStart={(e) => e.dataTransfer.setData("issueId", issue.id)} onClick={() => onEdit(issue)} className="group cursor-pointer rounded-lg border border-[#dfe4e1] bg-white p-3.5 shadow-[0_1px_2px_rgba(16,42,27,.06)] transition hover:-translate-y-px hover:border-[#91b5a0] hover:shadow-[0_5px_12px_rgba(16,42,27,.09)]"><div className="flex items-center justify-between gap-2"><span className={`rounded-md px-2 py-1 text-[9px] font-bold ${typeMeta[2]}`}>{typeMeta[0]} {typeMeta[1]}</span><span title={`${issue.priority.toLowerCase()} priority`} className={`text-xs font-black ${issue.priority === "URGENT" ? "text-black" : issue.priority === "HIGH" ? "text-[#254c38]" : "text-[#7c8c83]"}`}>{issue.priority === "URGENT" ? "↑↑" : issue.priority === "HIGH" ? "↑" : issue.priority === "LOW" ? "↓" : "="}</span></div><h3 className="mt-3 text-[13px] font-semibold leading-5 text-[#17231c] group-hover:text-[#126944]">{issue.title}</h3>{issue.description && <p className="mt-1.5 line-clamp-2 text-[11px] leading-[17px] text-[#728077]">{issue.description}</p>}{(Boolean(issue.childTotal) || issue.dueDate) && <div className="mt-3 flex flex-wrap gap-1.5 text-[9px] font-bold">{Boolean(issue.childTotal) && <span className="rounded-md bg-[#e7f3ec] px-2 py-1 text-[#176b48]">{issue.childDone ?? 0}/{issue.childTotal} children done</span>}{issue.dueDate && <span className={`rounded-md px-2 py-1 ${overdue ? "bg-[#18221d] text-white" : "bg-[#eff3f1] text-[#52645a]"}`}>{overdue ? "Overdue" : "Due"} {formatDeadline(issue.dueDate)}</span>}</div>}<div className="mt-4 flex items-center text-[10px] text-[#77847c]"><b className="text-[#4d6055]">{issue.key}</b><span className="ml-auto" title="Linked test cases">✓ {issue.testCases?.length ?? 0}</span><span className="ml-2" title="Comments">⌁ {issue.comments}</span><span className="ml-2 rounded-md bg-[#f0f3f1] px-1.5 py-1 font-bold" title="Story points">{issue.points}</span><span className="ml-2"><Avatar initials={issue.assignee || "—"} small /></span></div></article>; }
function Avatar({ initials, small = false }: { initials: string; small?: boolean }) { return <span className={`grid ${small ? "size-7 text-[9px]" : "size-9 text-[10px]"} place-items-center rounded-full border-2 border-white font-bold text-white ${avatarColors[initials] ?? "bg-[#177a50]"}`}>{initials}</span>; }
function formatDeadline(value: string) { return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" }); }

function EmployeeDashboard({ user, initials, board, organizations, activity, onEdit, onOpenBoard, onOpenProjects, onOpenMyWork, onCreateIssue, onRefresh }: { user: SignedInUser; initials: string; board: Board; organizations: WorkspaceOrganization[]; activity: ActivityEntry[]; onEdit: (issue: Issue) => void; onOpenBoard: () => void; onOpenProjects: () => void; onOpenMyWork: () => void; onCreateIssue: () => void; onRefresh: () => Promise<void> }) {
  const assigned = board.issues.filter((issue) => issue.assignee === initials);
  const completed = assigned.filter((issue) => issue.status === "DONE");
  const active = assigned.filter((issue) => issue.status === "IN_PROGRESS" || issue.status === "IN_REVIEW");
  const atRisk = assigned.filter((issue) => issue.status !== "DONE" && (issue.priority === "HIGH" || issue.priority === "URGENT" || Boolean(issue.dueDate && new Date(issue.dueDate).getTime() < pageLoadedAt)));
  const assignedPoints = assigned.reduce((sum, issue) => sum + issue.points, 0);
  const completedPoints = completed.reduce((sum, issue) => sum + issue.points, 0);
  const completion = Math.round((completedPoints / Math.max(assignedPoints, 1)) * 100);
  const projects = organizations.flatMap((organization) => organization.projects.map((project) => ({ ...project, organizationName: organization.name })));
  return <section>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><div><div className="text-xs font-bold uppercase tracking-[.14em] text-[#178055]">Employee workspace</div><h1 className="mt-1 text-3xl font-bold tracking-[-0.035em] lg:text-[38px]">My dashboard</h1><p className="mt-2 text-sm text-[#68776e]">A personalized view of your work, delivery progress, projects, and team updates.</p></div><div className="flex gap-2"><button type="button" onClick={() => void onRefresh()} className="rounded-lg border border-[#d7e2db] bg-white px-4 py-2.5 text-sm font-bold text-[#3c5045] hover:bg-[#f1f6f3]">↻ Refresh</button><button type="button" onClick={onCreateIssue} className="rounded-lg bg-[#177a50] px-5 py-2.5 text-sm font-bold text-white shadow-[0_5px_14px_rgba(23,122,80,.2)]">＋ Create issue</button></div></div>
    <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><DashboardMetric label="Assigned to me" value={assigned.length} detail={`${assignedPoints} total points`} tone="dark" /><DashboardMetric label="In progress" value={active.length} detail="Actively moving" /><DashboardMetric label="Completed" value={completed.length} detail={`${completion}% of assigned points`} /><DashboardMetric label="Needs attention" value={atRisk.length} detail="Priority or overdue" /></div>
    <div className="grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
      <div className="space-y-4">
        <DashboardPanel title="Welcome" action={<button type="button" onClick={onOpenBoard} className="text-xs font-bold text-[#16734d]">Open board →</button>}>
          <div className="grid gap-5 rounded-xl bg-[#10251b] p-5 text-white sm:grid-cols-[auto_1fr] sm:items-center"><div className="grid size-16 place-items-center rounded-2xl bg-[#3eb87a] text-xl font-black">{initials}</div><div><h2 className="text-xl font-bold">Welcome back, {user.name.split(" ")[0]}</h2><p className="mt-1 text-sm leading-6 text-white/65">You are working as {user.jobTitle || "a project team member"} in {board.organization.name}. Your current project is <b className="text-white">{board.project.name}</b>.</p><div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#48c98b]" style={{ width: `${completion}%` }} /></div><div className="mt-2 text-[11px] text-white/55">{completedPoints} of {assignedPoints} assigned points completed</div></div></div>
        </DashboardPanel>
        <DashboardPanel title="Assigned to me" subtitle={`${assigned.length} issues in ${board.project.name}`} action={<button type="button" onClick={onOpenMyWork} className="text-xs font-bold text-[#16734d]">View all →</button>}>
          {assigned.length === 0 ? <div className="grid min-h-36 place-items-center text-center"><div><div className="text-2xl text-[#5aa67c]">✓</div><div className="mt-2 text-sm font-bold">You have no assigned issues</div><p className="mt-1 text-xs text-slate-400">Enjoy the clear queue or pick up new work from the board.</p></div></div> : <div className="divide-y divide-[#e7ebe8]">{assigned.slice(0, 7).map((issue) => <button type="button" key={issue.id} onClick={() => onEdit(issue)} className="flex w-full items-center gap-3 px-1 py-3 text-left hover:bg-[#f7faf8]"><span className="w-16 shrink-0 text-[10px] font-bold text-[#16734d]">{issue.key}</span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{issue.title}</span><span className="mt-0.5 flex gap-2 text-[9px] text-slate-400">{Boolean(issue.childTotal) && <span>{issue.childDone ?? 0}/{issue.childTotal} children</span>}{issue.dueDate && <span>Due {formatDeadline(issue.dueDate)}</span>}</span></span><StatusBadge status={issue.status} compact /><span className="grid size-7 place-items-center rounded-full bg-[#e5f2ea] text-[9px] font-bold text-[#176b48]">{issue.points}</span></button>)}</div>}
        </DashboardPanel>
        <DashboardPanel title="Projects" subtitle={`${projects.length} accessible projects`} action={<button type="button" onClick={onOpenProjects} className="text-xs font-bold text-[#16734d]">Project directory →</button>}>
          <div className="grid gap-2 sm:grid-cols-2">{projects.slice(0, 6).map((project) => <button type="button" key={project.id} onClick={onOpenProjects} className={`flex items-center gap-3 rounded-xl border p-3 text-left ${project.id === board.project.id ? "border-[#8dc3a5] bg-[#f0f8f4]" : "border-[#e0e6e2] hover:bg-[#f7faf8]"}`}><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#163d2b] text-[10px] font-black text-white">{project.key}</span><span className="min-w-0"><b className="block truncate text-xs">{project.name}</b><span className="block truncate text-[10px] text-slate-400">{project.organizationName}</span></span></button>)}</div>
        </DashboardPanel>
      </div>
      <div className="space-y-4">
        <DashboardPanel title="Delivery progress" subtitle={board.sprint.name} action={<span className="text-xs font-bold text-[#16734d]">{completion}% complete</span>}>
          <div className="grid place-items-center py-4"><div className="relative grid size-44 place-items-center rounded-full" style={{ background: `conic-gradient(#19875a ${completion * 3.6}deg, #e7eee9 0deg)` }}><div className="grid size-32 place-items-center rounded-full bg-white text-center"><div><div className="text-3xl font-bold text-[#153d2b]">{completion}%</div><div className="text-[10px] uppercase tracking-wider text-slate-400">My progress</div></div></div></div><div className="mt-5 grid w-full grid-cols-3 gap-2 text-center"><div><b className="text-lg">{assigned.length - completed.length}</b><div className="text-[10px] text-slate-400">Open</div></div><div><b className="text-lg">{active.length}</b><div className="text-[10px] text-slate-400">Active</div></div><div><b className="text-lg text-[#168156]">{completed.length}</b><div className="text-[10px] text-slate-400">Done</div></div></div></div>
        </DashboardPanel>
        <DashboardPanel title="Activity stream" subtitle={`${board.project.name} team activity`} action={<span className="text-[10px] text-slate-400">Latest updates</span>}>
          {activity.length === 0 ? <div className="grid min-h-40 place-items-center text-xs text-slate-400">No recent project activity.</div> : <div className="space-y-1">{activity.slice(0, 8).map((entry) => { const issue = entry.issue ? board.issues.find((item) => item.id === entry.issue?.id) : null; return <button type="button" key={entry.id} onClick={() => issue && onEdit(issue)} className="flex w-full gap-3 rounded-lg p-2.5 text-left hover:bg-[#f5f9f6]"><span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-[#e1f1e8] text-[10px] text-[#167a51]">◷</span><span className="min-w-0"><span className="block text-xs"><b>{entry.actor?.name ?? "Trackline"}</b> {activityLabel(entry.action)}</span>{entry.issue && <span className="mt-0.5 block truncate text-[10px] font-semibold text-[#16734d]">{entry.issue.project.key}-{entry.issue.number} · {entry.issue.title}</span>}<span className="mt-0.5 block text-[9px] text-slate-400">{formatActivityTime(entry.createdAt)}</span></span></button>; })}</div>}
        </DashboardPanel>
      </div>
    </div>
  </section>;
}

function DashboardMetric({ label, value, detail, tone = "light" }: { label: string; value: number; detail: string; tone?: "light" | "dark" }) { return <div className={`rounded-xl border p-4 ${tone === "dark" ? "border-[#183e2b] bg-[#10251b] text-white" : "border-[#dce5df] bg-white"}`}><div className={`text-[10px] font-bold uppercase tracking-[.12em] ${tone === "dark" ? "text-[#8fc3a7]" : "text-slate-400"}`}>{label}</div><div className="mt-2 text-3xl font-bold">{value}</div><div className={`mt-1 text-[11px] ${tone === "dark" ? "text-white/50" : "text-slate-500"}`}>{detail}</div></div>; }
function DashboardPanel({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode }) { return <article className="overflow-hidden rounded-xl border border-[#dce5df] bg-white shadow-[0_1px_2px_rgba(16,42,27,.03)]"><header className="flex items-center justify-between gap-3 border-t-2 border-t-[#24835a] border-b border-b-[#e8ece9] px-4 py-3"><div><h2 className="text-sm font-bold">{title}</h2>{subtitle && <p className="mt-0.5 text-[10px] text-slate-400">{subtitle}</p>}</div>{action}</header><div className="p-4">{children}</div></article>; }

function IssueListView({ title, description, issues, onEdit }: { title: string; description: string; issues: Issue[]; onEdit: (issue: Issue) => void }) {
  return <section className="overflow-hidden rounded-2xl border border-[#dbe6df] bg-white"><div className="border-b bg-[#f8fbf9] px-6 py-5"><div className="flex items-end justify-between gap-3"><div><h2 className="text-xl font-bold">{title}</h2><p className="mt-1 text-sm text-slate-500">{description}</p></div><span className="rounded-full bg-[#e3f1e9] px-3 py-1 text-xs font-bold text-[#176b48]">{issues.length} issues</span></div></div>{issues.length === 0 ? <EmptyState title="No matching issues" body="Create an issue, change the filter, or switch projects." /> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b bg-white text-[11px] uppercase tracking-wider text-slate-400"><tr><th className="px-6 py-3">Key</th><th className="px-4 py-3">Summary</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Assignee</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Points</th></tr></thead><tbody className="divide-y">{issues.map((issue) => <tr key={issue.id} onClick={() => onEdit(issue)} className="cursor-pointer hover:bg-[#f4f9f6]"><td className="px-6 py-4 font-bold text-[#16734d]">{issue.key}</td><td className="px-4 py-4"><div className="font-semibold">{issue.title}</div><div className="mt-1 max-w-md truncate text-xs text-slate-400">{issue.description}</div></td><td className="px-4 py-4 text-xs font-bold">{issue.type}</td><td className="px-4 py-4">{issue.assignee}</td><td className="px-4 py-4"><StatusBadge status={issue.status} /></td><td className="px-4 py-4">{issue.points}</td></tr>)}</tbody></table></div>}</section>;
}

function ProjectsView({ organizations, activeProjectId, onSelectProject, onCreateProject }: { organizations: WorkspaceOrganization[]; activeProjectId: string; onSelectProject: (projectId: string) => Promise<void>; onCreateProject: () => void }) {
  const projectCount = organizations.reduce((sum, organization) => sum + organization.projects.length, 0);
  return <section className="rounded-2xl border border-[#dbe6df] bg-white p-6"><div className="flex flex-wrap items-center justify-between gap-4"><div><div className="text-xs font-bold uppercase tracking-wider text-[#178055]">Project directory</div><h2 className="mt-1 text-2xl font-bold">Choose what you want to work on</h2><p className="mt-1 text-sm text-slate-500">Selecting a project changes the board, list, timeline, workload, and activity context.</p></div><button type="button" onClick={onCreateProject} className="rounded-xl bg-[#177a50] px-5 py-3 text-sm font-bold text-white">＋ Create project</button></div><div className="mt-7 space-y-7">{organizations.map((organization) => <div key={organization.id}><div className="mb-3 flex items-center gap-2"><span className="grid size-8 place-items-center rounded-lg bg-[#dff0e7] text-xs font-bold text-[#176b48]">{organization.name.slice(0, 1)}</span><h3 className="font-bold">{organization.name}</h3><span className="text-xs text-slate-400">{organization.projects.length} projects</span></div><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{organization.projects.map((project) => <button type="button" key={project.id} onClick={() => onSelectProject(project.id)} className={`rounded-2xl border p-5 text-left transition hover:-translate-y-0.5 hover:shadow-md ${project.id === activeProjectId ? "border-[#51ad7a] bg-[#f0f8f4]" : "border-[#dce6e0]"}`}><div className="flex items-center justify-between"><span className="rounded-lg bg-[#153c2a] px-2.5 py-1 text-xs font-black text-white">{project.key}</span>{project.id === activeProjectId && <span className="text-xs font-bold text-[#177a50]">✓ Selected</span>}</div><div className="mt-4 font-bold">{project.name}</div><p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">{project.description || "No project description yet."}</p><div className="mt-4 text-xs font-bold text-[#176b48]">{project.id === activeProjectId ? "Open now" : "Open project →"}</div></button>)}</div></div>)}</div>{projectCount === 0 && <EmptyState title="No projects yet" body="Create your first project to generate a workflow board." />}</section>;
}

function MyWorkView({ issues, onEdit }: { issues: Issue[]; onEdit: (issue: Issue) => void }) {
  const open = issues.filter((issue) => issue.status !== "DONE"); const completed = issues.filter((issue) => issue.status === "DONE");
  return <section className="space-y-5"><div className="grid gap-4 sm:grid-cols-3"><MetricCard label="Assigned to me" value={issues.length} detail="All current project work" /><MetricCard label="Still open" value={open.length} detail="Needs attention" /><MetricCard label="Completed" value={completed.length} detail="Delivered work" /></div><IssueListView title="My assigned work" description="Issues assigned to your account in the selected project." issues={issues} onEdit={onEdit} /></section>;
}

function TeamWorkloadView({ board, issues, onEdit }: { board: Board; issues: Issue[]; onEdit: (issue: Issue) => void }) {
  const unassigned = issues.filter((issue) => issue.assignee === "—");
  return <section className="rounded-2xl border border-[#dbe6df] bg-white p-6"><div><div className="text-xs font-bold uppercase tracking-wider text-[#178055]">Assignment overview</div><h2 className="mt-1 text-2xl font-bold">Team workload</h2><p className="mt-1 text-sm text-slate-500">Every teammate and the stories, tasks, and bugs currently assigned to them.</p></div><div className="mt-7 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{board.members.map((member) => { const assigned = issues.filter((issue) => issue.assignee === member.initials); const done = assigned.filter((issue) => issue.status === "DONE").length; const points = assigned.reduce((sum, issue) => sum + issue.points, 0); return <article key={member.id} className="rounded-2xl border border-[#dce7e0] bg-[#fafcfb] p-5"><div className="flex items-center gap-3"><Avatar initials={member.initials} /><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-bold">{member.name}</h3><div className="text-xs text-slate-400">{assigned.length} assigned · {points} points</div></div><span className="rounded-full bg-[#e4f2ea] px-2 py-1 text-[10px] font-bold text-[#176b48]">{done}/{assigned.length} done</span></div><div className="mt-4 space-y-2">{assigned.length === 0 ? <div className="rounded-xl border border-dashed p-4 text-center text-xs text-slate-400">No assigned work</div> : assigned.slice(0, 6).map((issue) => <button type="button" key={issue.id} onClick={() => onEdit(issue)} className="flex w-full items-center gap-3 rounded-xl border bg-white p-3 text-left hover:border-[#a9cbb8]"><span className="text-[10px] font-bold text-[#168156]">{issue.key}</span><span className="min-w-0 flex-1 truncate text-xs font-semibold">{issue.title}</span><StatusBadge status={issue.status} compact /></button>)}{assigned.length > 6 && <div className="px-2 text-xs text-slate-400">+ {assigned.length - 6} additional assignments</div>}</div></article>; })}{unassigned.length > 0 && <article className="rounded-2xl border border-dashed border-[#c6d5cc] bg-[#f8faf9] p-5"><div className="font-bold">Unassigned work</div><div className="mt-1 text-xs text-slate-400">{unassigned.length} issues need an owner</div><div className="mt-4 space-y-2">{unassigned.slice(0, 6).map((issue) => <button type="button" key={issue.id} onClick={() => onEdit(issue)} className="flex w-full gap-2 rounded-lg bg-white p-3 text-left text-xs"><b className="text-[#168156]">{issue.key}</b><span className="truncate">{issue.title}</span></button>)}</div></article>}</div></section>;
}

function HelpView() {
  const items = [
    ["⌂", "My dashboard", "Open your personalized assignment, progress, project, and activity overview."], ["▦", "Workspace", "Return to the active project's Kanban board."], ["⌕", "Search", "Find issues by key, title, or description using the top search field."], ["↗", "Timeline", "Plan work across months and see estimated or scheduled completion duration."], ["▦", "Projects", "Browse every organization project and switch the active board."], ["◎", "My work", "Show only issues assigned to your signed-in account."], ["◉", "Team workload", "See every teammate, their assigned issues, points, and completion count."], ["◷", "Activity log", "Open the durable audit history produced from team changes."], ["⚙", "Workspace settings", "Create organizations/projects, invite people, and update roles."],
  ];
  return <section className="rounded-2xl border border-[#dbe6df] bg-white p-6"><div className="text-xs font-bold uppercase tracking-wider text-[#178055]">Navigation guide</div><h2 className="mt-1 text-2xl font-bold">What every left-bar button does</h2><p className="mt-1 text-sm text-slate-500">Each control now opens a working Trackline view or management action.</p><div className="mt-7 grid gap-3 md:grid-cols-2">{items.map(([icon, title, body]) => <article key={title} className="flex gap-4 rounded-2xl border bg-[#fafcfb] p-5"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#dff0e7] text-lg text-[#176b48]">{icon}</span><div><h3 className="text-sm font-bold">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{body}</p></div></article>)}</div></section>;
}

function StatusBadge({ status, compact = false }: { status: string; compact?: boolean }) { return <span className={`inline-flex rounded-full font-bold ${compact ? "px-2 py-1 text-[8px]" : "px-3 py-1 text-[10px]"} ${status === "DONE" ? "bg-[#dff3e7] text-[#14734b]" : status === "IN_PROGRESS" || status === "IN_REVIEW" ? "bg-[#e8f0eb] text-[#365d49]" : "bg-[#eef1ef] text-[#68766e]"}`}>{status.replaceAll("_", " ")}</span>; }
function MetricCard({ label, value, detail }: { label: string; value: number; detail: string }) { return <div className="rounded-2xl border border-[#dbe6df] bg-white p-5"><div className="text-xs font-bold uppercase tracking-wider text-slate-400">{label}</div><div className="mt-2 text-3xl font-bold text-[#176b48]">{value}</div><div className="mt-1 text-xs text-slate-500">{detail}</div></div>; }
function EmptyState({ title, body }: { title: string; body: string }) { return <div className="m-5 grid min-h-48 place-items-center rounded-2xl border border-dashed border-[#c7d8ce] bg-[#f8faf9] p-8 text-center"><div><div className="text-3xl text-[#62a981]">◇</div><h3 className="mt-3 font-bold">{title}</h3><p className="mt-1 text-sm text-slate-500">{body}</p></div></div>; }

function WorkspaceDrawer({ mode, loading, activity, notifications, onClose, onMarkRead, onOpenIssue }: { mode: "activity" | "notifications"; loading: boolean; activity: ActivityEntry[]; notifications: NotificationEntry[]; onClose: () => void; onMarkRead: () => void; onOpenIssue: (id: string) => void }) {
  const items = mode === "activity" ? activity : notifications;
  return <div className="fixed inset-0 z-50 flex justify-end bg-[#07130d]/35" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}><aside aria-label={mode === "activity" ? "Project activity" : "Notifications"} className="flex h-full w-full max-w-[460px] flex-col border-l border-[#d8e5dd] bg-white shadow-2xl"><header className="flex items-center justify-between border-b border-[#e0e9e3] px-6 py-5"><div><div className="text-xs font-bold uppercase tracking-[.16em] text-[#178055]">Trackline workspace</div><h2 className="mt-1 text-2xl font-bold capitalize">{mode}</h2></div><button type="button" onClick={onClose} className="grid size-10 place-items-center rounded-xl border border-[#dce6e0] text-lg hover:bg-[#f0f6f2]">✕</button></header>{mode === "notifications" && notifications.some((item) => !item.readAt) && <div className="border-b bg-[#f4f9f6] px-6 py-3 text-right"><button type="button" onClick={onMarkRead} className="text-sm font-bold text-[#14734b]">Mark all as read</button></div>}<div className="flex-1 overflow-y-auto p-4">{loading ? <div className="grid h-40 place-items-center text-sm text-slate-500">Loading {mode}…</div> : items.length === 0 ? <div className="m-2 rounded-2xl border border-dashed border-[#bfd1c6] bg-[#f7faf8] p-8 text-center"><div className="text-3xl">{mode === "activity" ? "◷" : "◇"}</div><h3 className="mt-3 font-bold">No {mode} yet</h3><p className="mt-1 text-sm leading-6 text-slate-500">Issue changes appear here after the background worker processes its outbox.</p></div> : mode === "activity" ? activity.map((entry) => <button type="button" key={entry.id} onClick={() => entry.issue && onOpenIssue(entry.issue.id)} className="mb-2 flex w-full gap-3 rounded-xl border border-transparent p-3 text-left hover:border-[#d9e8df] hover:bg-[#f5faf7]"><div className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-[#e2f2e9] text-[#167a51]">◷</div><div className="min-w-0"><div className="text-sm"><b>{entry.actor?.name ?? "Trackline"}</b> {activityLabel(entry.action)}</div>{entry.issue && <div className="mt-1 truncate text-sm font-semibold text-[#16734d]">{entry.issue.project.key}-{entry.issue.number} · {entry.issue.title}</div>}<div className="mt-1 text-xs text-slate-400">{formatActivityTime(entry.createdAt)}</div></div></button>) : notifications.map((entry) => <button type="button" key={entry.id} onClick={() => entry.issue && onOpenIssue(entry.issue.id)} className={`mb-2 flex w-full gap-3 rounded-xl border p-3 text-left ${entry.readAt ? "border-transparent bg-white" : "border-[#cbe4d6] bg-[#f1f9f5]"}`}><span className={`mt-2 size-2 shrink-0 rounded-full ${entry.readAt ? "bg-slate-300" : "bg-[#199360]"}`} /><div className="min-w-0"><div className="text-sm font-bold">{entry.title}</div><div className="mt-1 truncate text-sm text-slate-600">{entry.body}</div><div className="mt-1 text-xs text-slate-400">{formatActivityTime(entry.createdAt)}</div></div></button>)}</div></aside></div>;
}

function activityLabel(action: string) {
  if (action === "issue.created") return "created an issue";
  if (action === "issue.updated") return "updated an issue";
  if (action === "issue.transitioned") return "changed an issue status";
  if (action === "comment.created") return "commented on an issue";
  if (action === "test-case.created") return "linked a test case";
  return action.replaceAll(".", " ");
}

function formatActivityTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
