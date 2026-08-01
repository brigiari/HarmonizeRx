"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Route } from "next";
import { Button } from "@/components/ui/Button";
import { useProjectStore } from "@/store/projectStore";

interface DemoLaunchButtonProps {
  variant?: "primary" | "secondary";
  label?: string;
}

/**
 * Loads the bundled demonstration project and opens it.
 *
 * Profiling 240 rows across 40 columns and scoring 400 candidate pairings takes
 * a moment on a slow device, so the work is deferred to a transition and the
 * button reports that it is busy rather than freezing silently.
 */
export function DemoLaunchButton({ variant = "primary", label = "Load demo project" }: DemoLaunchButtonProps) {
  const router = useRouter();
  const loadDemoProject = useProjectStore((state) => state.loadDemoProject);
  const [pending, startTransition] = useTransition();
  const [working, setWorking] = useState(false);

  const busy = pending || working;

  return (
    <Button
      variant={variant}
      disabled={busy}
      aria-live="polite"
      onClick={() => {
        setWorking(true);
        // Yield a frame so the disabled state paints before the synchronous
        // profiling and matching work begins.
        requestAnimationFrame(() => {
          const id = loadDemoProject();
          startTransition(() => router.push(`/projects/${id}` as Route));
          setWorking(false);
        });
      }}
    >
      {busy ? "Preparing demo…" : label}
    </Button>
  );
}
