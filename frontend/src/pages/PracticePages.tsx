import { CodingAssistant } from "../components/CodingAssistant";
import { LoadingLabel, RequestFeedback } from "../components/RequestFeedback";
import { useResource } from "../utils/useResource";
import { useDrafts } from "../utils/useDrafts";
import { useAuth } from "../context/auth-context";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import Editor from "../components/CodeEditor";
import { AppLayout } from "../components/AppLayout";
import { apiRequest } from "../api/client";
import type { ExecutionResultPayload, Problem } from "../types";

type CatalogEntry = Pick<Problem, "id" | "title" | "difficulty" | "topics">;
type Catalog = { problems: CatalogEntry[]; total: number; page: number; pageSize: number };
type Result = { id: string; status: string; verdict?: string; executionTime?: number | null; memoryUsed?: number | null; passedCount?: number; testCount?: number };
type Attempt = Result & { language: string; createdAt: string };
const languages = ["python", "javascript", "typescript", "java", "cpp", "c", "go"];

export function PracticeCatalog() {
  const [filter, setFilter] = useState({ search: "", difficulty: "", topic: "", tag: "" });
  const [query, setQuery] = useState({ ...filter, page: 1 });
  const params = new URLSearchParams({ ...query, page: String(query.page) });
  const { data: catalog, loading, error, retry } = useResource<Catalog>("/api/problems?" + params);

  function search(event: FormEvent) {
    event.preventDefault();
    setQuery({ ...filter, page: 1 });
  }

  return <AppLayout>
    <main className="mx-auto w-full max-w-5xl p-5 md:p-8">
      <h1 className="text-2xl font-semibold">Practice problems</h1>
      <form className="my-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" onSubmit={search}>
        <input className="rounded border border-[#2C303A] p-2" aria-label="Search problems" placeholder="Search problems" value={filter.search} onChange={e => setFilter({ ...filter, search: e.target.value })} />
        <select className="rounded border border-[#2C303A] p-2" aria-label="Difficulty" value={filter.difficulty} onChange={e => setFilter({ ...filter, difficulty: e.target.value })}>
          <option value="">All difficulties</option><option>EASY</option><option>MEDIUM</option><option>HARD</option>
        </select>
        <input className="rounded border border-[#2C303A] p-2" aria-label="Topic" placeholder="Topic" value={filter.topic} onChange={e => setFilter({ ...filter, topic: e.target.value })} />
        <input className="rounded border border-[#2C303A] p-2" aria-label="Tag or company" placeholder="Tag or company" value={filter.tag} onChange={e => setFilter({ ...filter, tag: e.target.value })} />
        <button className="rounded bg-[#345AC7] px-4 py-2 text-white">Search</button>
      </form>
      <RequestFeedback {...{ loading, error, retry }} label="Loading problems…" />
      {catalog?.problems.length === 0 && <p>No problems match this search.</p>}
      <ul className="divide-y divide-[#2C303A]">
        {catalog?.problems.map(problem => <li key={problem.id}>
          <Link className="flex justify-between gap-3 py-4 hover:underline" to={"/practice/" + problem.id}>
            <span>{problem.title}</span><span className="text-xs font-medium">{problem.difficulty.toLowerCase()}</span>
          </Link>
        </li>)}
      </ul>
      {catalog && <div className="mt-6 flex items-center gap-4">
        <button disabled={query.page === 1} onClick={() => setQuery({ ...query, page: query.page - 1 })}>Previous</button>
        <span>Page {catalog.page}</span>
        <button disabled={query.page * catalog.pageSize >= catalog.total} onClick={() => setQuery({ ...query, page: query.page + 1 })}>Next</button>
      </div>}
    </main>
  </AppLayout>;
}

function PracticeEditor({ problem }: { problem: Problem }) {
  const [language, setLanguage] = useState("python");
  const { user } = useAuth();
  const [drafts, setDrafts] = useDrafts("evermore:practice-draft:" + user?.id + ":" + problem.id + ":" + "practice");
  const [input, setInput] = useState("");
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sample, setSample] = useState<ExecutionResultPayload | null>(null);
  const [submission, setSubmission] = useState<Result | null>(null);
  const [working, setWorking] = useState<"run" | "submit" | null>(null);
  const [error, setError] = useState("");
  const code = drafts[language] ?? problem.starterCode?.[language] ?? "";
  const pendingId = submission && ["QUEUED", "RUNNING"].includes(submission.status) ? submission.id : null;
  const history = useResource<Attempt[]>(
    historyOpen ? "/api/submissions/user/me?problemId=" + encodeURIComponent(problem.id) : null,
    0, pendingId ? 2500 : 0,
  );

  useEffect(() => {
    if (!pendingId) return;
    let active = true;
    const timer = window.setInterval(() => {
      void apiRequest<Result>("/api/submissions/" + pendingId).then(result => {
        if (active) { setSubmission(result); setError(""); }
      }).catch(() => { if (active) setError("Could not reach the judge. Retrying…"); });
    }, 1500);
    return () => { active = false; window.clearInterval(timer); };
  }, [pendingId]);

  async function run(submit: boolean) {
    if (!code.trim() || working || pendingId) return;
    setWorking(submit ? "submit" : "run");
    setError("");
    setSample(null);
    if (submit) setSubmission(null);
    try {
      if (submit) {
        setSubmission(await apiRequest<Result>("/api/submissions", {
          method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() },
          body: JSON.stringify({ problemId: problem.id, language, code }),
        }));
      } else {
        setSample(await apiRequest<ExecutionResultPayload>("/api/problems/" + problem.id + "/run", {
          method: "POST", body: JSON.stringify({ language, code, customInput: input || undefined }),
        }));
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "The request failed.");
    } finally {
      setWorking(null);
    }
  }

  return <div className="grid min-w-0 gap-6 lg:grid-cols-2">
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">{problem.title}</h1>
      <p className="text-sm">{problem.difficulty.toLowerCase()}</p>
      <p className="whitespace-pre-wrap">{problem.description}</p>
      {problem.constraints.length > 0 && <ul className="list-inside list-disc">{problem.constraints.map(text => <li key={text}>{text}</li>)}</ul>}
      {problem.testCases?.map((test, index) => <div key={index} className="rounded border border-[#2C303A] p-3">
        <h2 className="font-medium">Example {index + 1}</h2>
        <pre className="mt-2 whitespace-pre-wrap">{test.input}</pre>
        <pre className="mt-1 whitespace-pre-wrap text-[#34D399]">{test.expectedOutput}</pre>
      </div>)}
      {problem.editorial && <details><summary>Editorial</summary><p className="mt-3 whitespace-pre-wrap">{problem.editorial}</p></details>}
    </section>
    <section className="min-w-0 space-y-3">
      <label className="block">Language <select className="ml-2 rounded border border-[#2C303A] p-2" value={language} onChange={e => setLanguage(e.target.value)}>
        {languages.map(id => <option key={id} value={id}>{id}</option>)}
      </select></label>
      <div className="overflow-hidden rounded border border-[#2C303A]">
        <Editor height="360px" language={language} value={code} theme="vs-dark" options={{ minimap: { enabled: false }, automaticLayout: true }}
          onChange={value => setDrafts(previous => ({ ...previous, [language]: value ?? "" }))} />
      </div>
      <label className="block">Custom input<textarea className="mt-1 w-full rounded border border-[#2C303A] p-2 font-mono" value={input} onChange={e => setInput(e.target.value)} maxLength={100000} /></label>
      <div className="flex gap-3">
        <button className="rounded border border-[#2C303A] px-4 py-2" disabled={Boolean(working || pendingId)} onClick={() => void run(false)}>{working === "run" ? <LoadingLabel>Running code…</LoadingLabel> : input ? "Run input" : "Run examples"}</button>
        <button className="rounded bg-[#345AC7] px-4 py-2 text-white" disabled={Boolean(working || pendingId)} onClick={() => void run(true)}>{working === "submit" ? <LoadingLabel>Submitting…</LoadingLabel> : "Submit"}</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded border border-[#2C303A] px-3 py-2" aria-expanded={assistantOpen}
          onClick={() => setAssistantOpen(open => !open)}>Coding assistant</button>
        <button type="button" className="rounded border border-[#2C303A] px-3 py-2" aria-expanded={historyOpen}
          onClick={() => setHistoryOpen(open => !open)}>Submission history</button>
      </div>
      {assistantOpen && <CodingAssistant endpoint={"/api/ai/problems/" + problem.id} code={code} language={language} />}
      {historyOpen && <section aria-label="Submission history" className="space-y-2 rounded-lg border border-[#2C303A] p-3">
        <RequestFeedback {...history} label="Loading submissions…" />
        {history.data?.length === 0 && <p className="text-sm">You haven’t submitted a solution to this problem yet.</p>}
        {history.data && <ul className="divide-y divide-[#2C303A] text-sm">
          {history.data.map(attempt => <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="capitalize">{(attempt.verdict ?? attempt.status).toLowerCase().replaceAll("_", " ")}</span>
            <span>{attempt.language} · <time dateTime={attempt.createdAt}>{new Date(attempt.createdAt).toLocaleString()}</time></span>
          </li>)}
        </ul>}
      </section>}
      {error && <p role="alert" className="text-[#F87171]">{error}</p>}
      {sample && <div aria-live="polite"> {sample.status.toLowerCase().replaceAll("_", " ")}
        {sample.memoryUsed > 0 && <p>{sample.runtime} ms CPU · {Math.round(sample.memoryUsed / 1024)} KB peak memory</p>}
        {sample.testCases.map(result => <pre key={result.testCaseIndex} className="whitespace-pre-wrap rounded bg-[#101116] p-3">{result.error || result.actualOutput}</pre>)}
      </div>}
      {pendingId && <LoadingLabel>{submission?.status === "QUEUED" ? "Waiting for the judge…" : "Judging your submission…"}</LoadingLabel>}
      {submission && !pendingId && <p aria-live="polite">{submission.verdict === "INTERNAL_ERROR" ? "Judging could not finish. Try submitting again." : (submission.verdict || submission.status).toLowerCase().replaceAll("_", " ")}
        {submission.testCount ? " • " + (submission.passedCount ?? 0) + " of " + submission.testCount + " tests passed" : ""}
        {Boolean(submission.memoryUsed) && " • " + (submission.executionTime ?? 0) + " ms CPU · " +
          Math.round((submission.memoryUsed ?? 0) / 1024) + " KB peak memory"}
      </p>}
    </section>
  </div>;
}

export function PracticeProblem() {
  const { problemId } = useParams();
  const { data: problem, loading, error, retry } = useResource<Problem>(problemId ? "/api/problems/" + problemId : null);
  return <AppLayout><main className="mx-auto w-full max-w-6xl p-5 md:p-8">
    <Link className="mb-5 inline-block text-[#7397FA]" to="/practice">All problems</Link>
    <RequestFeedback {...{ loading, error, retry }} label="Loading problem…" />
    {problem && <PracticeEditor key={problem.id} problem={problem} />}
  </main></AppLayout>;
}

