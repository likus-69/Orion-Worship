import { useEffect, useRef } from "react";

import { presenterAction, type PresenterAction } from "@/lib/presenter-keys";

/** Run a handler when its presenter key is pressed. Keys without a handler are left alone. */
export function usePresenterKeys(handlers: Partial<Record<PresenterAction, () => void>>) {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = presenterAction(e);
      const handler = action && latest.current[action];
      if (!handler) return;
      e.preventDefault();
      handler();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
