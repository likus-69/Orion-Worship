import { useEffect, useState } from "react";

/**
 * True for a few seconds after the mouse moves. The screen's controls and the
 * cursor only show then, so an audience never sees them.
 */
export function useIdleChrome(delay = 2500): boolean {
  const [active, setActive] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onMove = (e: MouseEvent) => {
      // Entering full screen can fire a move with no distance; ignore it.
      if (e.movementX === 0 && e.movementY === 0) return;
      setActive(true);
      clearTimeout(timer);
      timer = setTimeout(() => setActive(false), delay);
    };
    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("mousemove", onMove);
      clearTimeout(timer);
    };
  }, [delay]);

  return active;
}
