import React from 'react';

export const SkeletonRows: React.FC<{ count?: number }> = ({ count = 4 }) => {
  return (
    <div className="space-y-2.5 animate-pulse" aria-label="Loading workspace data">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="h-12 rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-card)] px-4 flex items-center justify-between"
        >
          <div className="h-3 w-48 rounded bg-[var(--dl-bg-elevated)]" />
          <div className="h-3 w-16 rounded bg-[var(--dl-bg-elevated)]" />
        </div>
      ))}
    </div>
  );
};
