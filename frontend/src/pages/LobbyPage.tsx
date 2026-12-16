import { ArrowRight, BookOpen, Check, Code2, Moon, Sun, Swords } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { BrandLogo } from "../components/BrandLogo";
import { useAuth } from "../context/auth-context";
import { useTheme } from "../context/theme-context";

const primary = "inline-flex items-center justify-center gap-2 rounded-xl bg-[#345AC7] px-5 py-3 text-sm font-semibold text-white hover:bg-[#2E50B3]";
const secondary = "inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-5 py-3 text-sm font-semibold hover:border-[var(--accent-primary)]";
const card = "min-w-0 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 sm:p-7";
const preview = "rounded-xl border border-[var(--border-color)] bg-[var(--bg-main)] p-4 font-mono text-xs";
const detail = "inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-readable)] hover:underline";

export function LobbyPage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  if (user) return <Navigate to="/practice" replace />;

  return <div className="min-h-screen bg-[var(--bg-main)] bg-[radial-gradient(ellipse_72%_260px_at_50%_0%,rgba(71,118,245,0.14),transparent_78%)] text-[var(--text-primary)]">
    <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-6 sm:py-8">
        <a href="/" aria-label="Evermore home" className="flex items-center gap-2 rounded-full border border-[var(--border-color)] bg-[var(--bg-main)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
          <span className="sm:hidden">Evermore</span>
          <span className="hidden sm:inline">Collaborative Coding &amp; 1v1 Arena</span>
        </a>
        <nav aria-label="Account" className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
          <button type="button" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="grid size-9 place-items-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)]">
            {theme === "dark" ? <Sun aria-hidden="true" className="size-4 text-amber-400" /> : <Moon aria-hidden="true" className="size-4 text-[var(--accent-readable)]" />}
          </button>
          <Link to="/signin" className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 sm:px-4">Sign In</Link>
          <Link to="/signup" className="rounded-lg bg-[#345AC7] px-3 py-2 text-white hover:bg-[#2E50B3] sm:px-4">Get Started</Link>
        </nav>
    </header>

    <main>
      <section aria-labelledby="home-title" className="px-5 pb-20 pt-9 text-center sm:pb-28 sm:pt-10 lg:pb-32">
        <BrandLogo size="xl" className="mx-auto" />
        <h1 id="home-title" className="mt-7 text-[clamp(2.55rem,7.7vw,4rem)] font-extrabold leading-[1.04] tracking-[-0.055em]">
          Build together.<br />
          <span className="text-[var(--accent-primary)]">Compete together.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-base leading-7 text-[var(--text-secondary)]">
          Practice coding at your own pace, solve problems with teammates in real time, or race an opponent to an accepted solution.
        </p>
        <div className="mx-auto mt-7 flex max-w-sm flex-col justify-center gap-3 sm:max-w-none sm:flex-row">
          <Link to="/battles" className={primary}><Swords aria-hidden="true" className="size-4" />Enter 1v1 Battle Arena</Link>
          <Link to="/collaborative" className={secondary}><Code2 aria-hidden="true" className="size-4 text-[var(--accent-readable)]" />Start Collaborative Session</Link>
        </div>
        <Link to="/practice" className={"mt-5 " + detail}>Browse practice problems <ArrowRight aria-hidden="true" className="size-4" /></Link>
      </section>
      <section aria-labelledby="ways-to-code" className="mx-auto max-w-6xl px-5 pb-16">
        <div className="mx-auto mb-8 max-w-xl text-center sm:mb-12">
          <h2 id="ways-to-code" className="text-balance text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Better together. Stronger in competition.</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)] sm:text-base">Choose a 1v1 match, share an editor with your team, or work through a problem on your own.</p>
        </div>
        <div className="grid gap-5 md:grid-cols-2 md:gap-8">
          <article className={card}>
            <h3 className="flex items-center gap-2 text-xl font-bold"><Swords aria-hidden="true" className="size-5 text-[var(--accent-readable)]" />1v1 Arena</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Same problem, same timer. The first accepted solution wins.</p>
            <figure className="my-5">
              <div className={preview}>
                <div className="flex flex-wrap justify-between gap-2 border-b border-[var(--border-color)] pb-3"><span>Sliding Window Maximum</span><span>11:42 remaining</span></div>
                <div className="mt-3 flex justify-between gap-2"><span>Player 1</span><span>9 / 10 tests</span></div>
                <div className="mt-2 flex justify-between gap-2 text-[var(--text-secondary)]"><span>Player 2</span><span>7 / 10 tests</span></div>
              </div>
              <figcaption className="mt-2 text-xs text-[var(--text-secondary)]">Example match</figcaption>
            </figure>
            <Link to="/battles" className={detail}>Enter the Arena <ArrowRight aria-hidden="true" className="size-4" /></Link>
          </article>
          <article className={card}>
            <h3 className="flex items-center gap-2 text-xl font-bold"><Code2 aria-hidden="true" className="size-5 text-[var(--accent-readable)]" />Collaborative Workspaces</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Edit code together, share output, chat, and map ideas on a shared whiteboard.</p>
            <figure className="my-5">
              <div className={preview}>
                <div className="flex flex-wrap justify-between gap-2 border-b border-[var(--border-color)] pb-3"><span>twoSum.ts</span><span>TypeScript</span></div>
                <pre className="mt-3 whitespace-pre-wrap break-words leading-5 text-[var(--accent-readable)]">{"function twoSum(nums: number[], target: number) {\n  const seen = new Map<number, number>();\n  // Find the matching pair.\n}"}</pre>
              </div>
              <figcaption className="mt-2 text-xs text-[var(--text-secondary)]">Example shared editor</figcaption>
            </figure>
            <Link to="/collaborative" className={detail}>Start Collaborating <ArrowRight aria-hidden="true" className="size-4" /></Link>
          </article>
          <article className={card + " flex flex-wrap items-center justify-between gap-4 md:col-span-2"}>
            <div>
              <h3 className="flex items-center gap-2 text-xl font-bold"><BookOpen aria-hidden="true" className="size-5 text-[var(--accent-readable)]" />Practice</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">Browse problems, run examples, and revisit your judged submissions.</p>
            </div>
            <Link to="/practice" className={secondary}>Find a problem <ArrowRight aria-hidden="true" className="size-4" /></Link>
          </article>
        </div>
        <p className="mt-10 flex flex-wrap justify-center gap-x-2 gap-y-1 text-center text-sm text-[var(--text-secondary)]">
          <Check aria-hidden="true" className="size-4 self-center text-[var(--accent-readable)]" /> Python, JavaScript, TypeScript, Java, C, C++, and Go
        </p>
      </section>
    </main>
  </div>;
}
