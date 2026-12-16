import { useState, type FormEvent } from "react";
import { apiRequest } from "../api/client";
import { LoadingLabel } from "./RequestFeedback";

type Turn = { role: "user" | "assistant"; content: string };

export function CodingAssistant({ endpoint, code, language }: { endpoint: string; code: string; language: string }) {
  const [prompt, setPrompt] = useState("");
  const [history, setHistory] = useState<Turn[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function ask(event: FormEvent) {
    event.preventDefault();
    const message = prompt.trim();
    if (!message || pending) return;
    setPending(true);
    setError("");
    try {
      const { reply } = await apiRequest<{ reply: string }>(endpoint, {
        method: "POST",
        body: JSON.stringify({ message, code: code.slice(0, 24000), language, history: history.slice(-8) }),
      });
      setHistory(previous => [...previous.slice(-8), { role: "user", content: message }, { role: "assistant", content: reply }]);
      setPrompt("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "The assistant could not reply. Try again.");
    } finally {
      setPending(false);
    }
  }

  return <section aria-label="Coding assistant" className="flex min-h-0 flex-col gap-3 p-3 text-sm">
    {!history.length && <p className="text-[#A1A1AA]">Ask for a hint or help debugging. Your prompt and editor code are sent to Gemini.</p>}
    <div role="log" aria-label="Assistant conversation" className="max-h-72 space-y-2 overflow-auto">
      {history.map((turn, index) => <div key={index} className="rounded-lg border border-[#2C303A] p-2">
        <p className="mb-1 font-semibold">{turn.role === "assistant" ? "Gemini" : "You"}</p>
        <p className="whitespace-pre-wrap break-words">{turn.content}</p>
      </div>)}
    </div>
    {error && <p role="alert" className="text-[#F87171]">{error}</p>}
    <form className="flex flex-col gap-2" onSubmit={ask}>
      <textarea aria-label="Ask for coding help" placeholder="What would you like help with?" className="min-w-0 rounded border border-[#2C303A] p-2"
        value={prompt} maxLength={4000} onChange={event => setPrompt(event.target.value)} disabled={pending} />
      <button className="self-start rounded bg-[#345AC7] px-3 py-2 text-white disabled:opacity-60" disabled={pending || !prompt.trim()}>
        {pending ? <LoadingLabel>Waiting for Gemini…</LoadingLabel> : "Ask Gemini"}
      </button>
    </form>
  </section>;
}
