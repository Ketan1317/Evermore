import { useEffect, useState } from "react";

export function useDrafts(key: string) {
  const [drafts, setDrafts] = useState<Record<string, string>>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) || "{}");
      if (!stored || typeof stored !== "object") return {};
      return Object.fromEntries(Object.entries(stored).filter(([, value]) => typeof value === "string" && value.length <= 90_000));
    } catch {
      return {};
    }
  });

  useEffect(() => {
    function save() {
      try {
        localStorage.setItem(key, JSON.stringify(drafts));
      } catch {
        // The editor remains usable when browser storage is unavailable.
      }
    }
    const timer = window.setTimeout(save, 1000);
    window.addEventListener("pagehide", save);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [key, drafts]);

  return [drafts, setDrafts] as const;
}

