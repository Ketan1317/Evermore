import { AlertCircle, Loader2 } from "lucide-react";
import { ListSkeleton } from "./Skeleton";

export function LoadingLabel({ children }: { children: string }) {
  return <span className="inline-flex items-center gap-2" role="status">
    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
    {children}
  </span>;
}

export function RequestFeedback({ loading, error, retry, label }: {
  loading?: boolean;
  error?: string;
  retry?: () => void;
  label: string;
}) {
  if (error) return <div className="flex flex-wrap items-center gap-3 rounded-lg border border-red-400/35 bg-red-400/10 p-3 text-sm">
    <p role="alert" className="flex flex-1 items-start gap-2">
      <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
      {error}
    </p>
    {retry && <button type="button" className="font-medium underline underline-offset-4" onClick={retry}>Try again</button>}
  </div>;
  if (!loading) return null;
  return <div className="space-y-2">
    <LoadingLabel>{label}</LoadingLabel>
    <ListSkeleton />
  </div>;
}

