"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const LONGEST_TIMER = 86_400_000;

/**
 * Shows `children` until a moment has passed, then `after`.
 *
 * Job and company pages are stored, and the first visitor after a quiet week
 * can receive an old copy. The browser checks the clock so that copy never
 * offers a job that has closed.
 */
export function Until({
  moment,
  children,
  after = null,
}: {
  moment: string;
  children: ReactNode;
  after?: ReactNode;
}) {
  const end = Date.parse(moment);
  const passed = useSyncExternalStore(
    (changed) => {
      const wait = end - Date.now();
      if (wait <= 0 || wait > LONGEST_TIMER) return () => {};
      const timer = setTimeout(changed, wait);
      return () => clearTimeout(timer);
    },
    () => Date.now() >= end,
    () => false,
  );
  return passed ? after : children;
}
