import { RequestFeedback } from "../components/RequestFeedback";
import { useResource } from "../utils/useResource";
import { useState, type FormEvent, type ReactNode } from "react";
import { apiRequest } from "../api/client";
import { AppLayout } from "../components/AppLayout";
import { useAuth } from "../context/auth-context";

const field = "rounded border border-[#2C303A] p-2";
const button = "rounded bg-[#345AC7] px-4 py-2 text-white";

function Screen({ title, children }: { title: string; children: ReactNode }) {
  return <AppLayout><main className="mx-auto w-full max-w-5xl space-y-5 p-5 md:p-8">
    <h1 className="text-2xl font-semibold">{title}</h1>{children}
  </main></AppLayout>;
}

function ManageRoles() {
  const [query, setQuery] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [status, setStatus] = useState("");
  const { data, error, retry, loading } = useResource<{ id: string; username: string; role: "USER" | "SETTER" | "ADMIN" }[]>(
    "/api/admin/users?search=" + encodeURIComponent(query), refresh,
  );
  async function update(userId: string, role: "USER" | "SETTER") {
    try {
      await apiRequest("/api/admin/users/" + userId + "/role", { method: "PATCH", body: JSON.stringify({ role }) });
      setStatus("Role updated.");
      setRefresh(value => value + 1);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not update this role.");
    }
  }
  return <section className="space-y-3">
    <h2 className="text-lg font-semibold">Account roles</h2>
    <label className="grid max-w-sm gap-1">Search username<input className={field} value={query} maxLength={24}
      onChange={event => setQuery(event.target.value)} /></label>
    <RequestFeedback {...{ loading, error, retry }} label="Loading account roles…" />
    {status && <p role="status">{status}</p>}
    <ul className="divide-y divide-[#2C303A]">
      {data?.map(account => <li className="flex items-center justify-between gap-3 py-2" key={account.id}>
        <span>{account.username} · {account.role === "SETTER" ? "Problem Setter" : account.role === "ADMIN" ? "Admin" : "User"}</span>
        {account.role !== "ADMIN" && <button className="text-[#7397FA] underline" onClick={() => {
          void update(account.id, account.role === "SETTER" ? "USER" : "SETTER");
        }}>{account.role === "SETTER" ? "Remove setter access" : "Grant setter access"}</button>}
      </li>)}
    </ul>
  </section>;
}

export function AdminPage() {
  const { user } = useAuth();
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");
  const [problemId, setProblemId] = useState("");
  const allowed = user?.role === "ADMIN" || user?.role === "SETTER";

  async function save(event: FormEvent) {
    event.preventDefault();
    try {
      const data: unknown = JSON.parse(draft);
      const updating = problemId.trim();
      await apiRequest("/api/admin/problems" + (updating ? "/" + encodeURIComponent(problemId.trim()) : ""), {
        method: updating ? "PATCH" : "POST", body: JSON.stringify(data),
      });
      setStatus("Saved.");
    } catch (error) {
      setStatus(error instanceof SyntaxError ? "Enter valid JSON." : error instanceof Error ? error.message : "Could not save.");
    }
  }

  return <Screen title="Authoring">
    {!allowed ? <p>Problem setter access is required.</p> : <form className="grid max-w-2xl gap-3" onSubmit={save}>
      <label className="grid gap-1">Problem ID for edits<input className={field} value={problemId} onChange={e => setProblemId(e.target.value)} /></label>
      <label className="grid gap-1">Details as JSON<textarea required rows={12} className={field + " font-mono"} value={draft} onChange={e => setDraft(e.target.value)}
        placeholder={'{"title":"","slug":"","externalId":1,"difficulty":"EASY","description":"","testCases":[]}'}
      /></label>
      <button className={button}>Save problem</button>
      {status && <p role="status">{status}</p>}
    </form>}
    {user?.role === "ADMIN" && <ManageRoles />}
  </Screen>;
}

