import React from "react";

interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = "" }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse rounded-md bg-[#1F222B] ${className}`}
  />
);

export const ListSkeleton: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="divide-y divide-[#2C303A]/60" aria-busy="true" aria-label="Loading items">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="py-3 px-2 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Skeleton className="h-8 w-8 rounded-md shrink-0" />
          <div className="space-y-2 flex-1 max-w-xs">
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-2.5 w-1/2" />
          </div>
        </div>
        <Skeleton className="h-5 w-16 rounded shrink-0" />
      </div>
    ))}
  </div>
);

export const ProfileSkeleton: React.FC = () => (
  <div className="p-6 md:p-8 max-w-4xl w-full mx-auto space-y-8" aria-busy="true" aria-label="Loading profile">
    <div className="pb-4 border-b border-[#2C303A] flex items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <Skeleton className="h-12 w-12 rounded-lg shrink-0" />
        <div className="space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-52" />
        </div>
      </div>
      <Skeleton className="h-8 w-24 rounded-lg" />
    </div>
    <div className="flex flex-wrap gap-8 py-4 border-b border-[#2C303A]">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="space-y-1.5">
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-2.5 w-20" />
        </div>
      ))}
    </div>
    <div className="space-y-3">
      <Skeleton className="h-3.5 w-32" />
      <div className="border border-[#2C303A] rounded-lg p-4 space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex justify-between">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-3 w-40" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const WorkspaceSkeleton: React.FC = () => (
  <div className="h-screen w-screen flex flex-col bg-[#0D0E12]" aria-busy="true" aria-label="Loading workspace">
    <div className="h-14 border-b border-[#2C303A] bg-[#101116] px-4 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <Skeleton className="h-7 w-24 rounded-lg" />
        <Skeleton className="h-4 w-32" />
      </div>
      <Skeleton className="h-8 w-48 rounded-full" />
      <div className="flex items-center gap-2">
        <Skeleton className="h-7 w-24 rounded-lg" />
        <Skeleton className="h-7 w-16 rounded-lg" />
      </div>
    </div>
    <div className="flex-1 flex overflow-hidden">
      <div className="flex-1 p-6 space-y-3">
        {Array.from({ length: 12 }).map((_, i) => (
          <Skeleton
            key={i}
            className="h-3.5"
          />
        ))}
      </div>
      <div className="hidden md:block w-80 lg:w-96 border-l border-[#2C303A] bg-[#181A20] p-4 space-y-4">
        <Skeleton className="h-8 w-full rounded-lg" />
        <Skeleton className="h-16 w-4/5 rounded-xl" />
        <Skeleton className="h-12 w-3/4 rounded-xl ml-auto" />
        <Skeleton className="h-20 w-5/6 rounded-xl" />
      </div>
    </div>
  </div>
);

export const BattleArenaSkeleton: React.FC = () => (
  <div className="h-screen w-screen flex flex-col bg-[#0D0E12]" aria-busy="true" aria-label="Loading battle arena">
    <div className="h-14 border-b border-[#2C303A] bg-[#101116] px-4 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <Skeleton className="h-7 w-24 rounded-lg" />
        <Skeleton className="h-5 w-32 rounded-full" />
      </div>
      <Skeleton className="h-7 w-36 rounded-lg" />
      <Skeleton className="h-7 w-20 rounded-lg" />
    </div>
    <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
      <div className="w-full lg:w-1/2 border-r border-[#2C303A] bg-[#181A20] p-6 space-y-4">
        <div className="flex justify-between items-center">
          <Skeleton className="h-6 w-52" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-5 w-16 rounded-md" />
          <Skeleton className="h-5 w-20 rounded-md" />
        </div>
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-24 w-full rounded-xl mt-4" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
      <div className="w-full lg:w-1/2 p-6 space-y-3">
        <div className="flex justify-between pb-3 border-b border-[#2C303A]">
          <Skeleton className="h-7 w-32 rounded-lg" />
          <div className="flex gap-2">
            <Skeleton className="h-7 w-24 rounded-lg" />
            <Skeleton className="h-7 w-20 rounded-lg" />
          </div>
        </div>
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} className="h-3.5 w-full" />
        ))}
      </div>
    </div>
  </div>
);

export const TopProgressBar: React.FC<{ active: boolean; color?: "violet" | "amber" | "emerald" }> = ({
  active,
  color = "violet",
}) => {
  if (!active) return null;
  const barColor =
    color === "amber"
      ? "bg-[#4776F5]"
      : color === "emerald"
      ? "bg-[#34D399]"
      : "bg-[#4776F5]";
  return (
    <div
      role="progressbar"
      aria-valuetext="In progress"
      className="h-0.5 w-full bg-transparent overflow-hidden relative z-50 shrink-0"
    >
      <div className={`h-full w-1/3 ${barColor} animate-[progress-slide_1.2s_ease-in-out_infinite] rounded-full`} />
    </div>
  );
};
