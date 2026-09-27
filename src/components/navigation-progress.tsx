"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [active, setActive] = useState(false);
  const startedAt = useRef(0);
  const fallbackTimer = useRef<number | null>(null);

  useEffect(() => {
    const finish = () => {
      if (fallbackTimer.current !== null)
        window.clearTimeout(fallbackTimer.current);
      const elapsed = Date.now() - startedAt.current;
      const delay = Math.max(0, 180 - elapsed);
      window.setTimeout(() => setActive(false), delay);
    };
    finish();
  }, [pathname, searchParams]);

  useEffect(() => {
    const start = () => {
      startedAt.current = Date.now();
      setActive(true);
      if (fallbackTimer.current !== null)
        window.clearTimeout(fallbackTimer.current);
      fallbackTimer.current = window.setTimeout(() => setActive(false), 10_000);
    };
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const next = new URL(anchor.href, window.location.href);
      if (next.origin !== window.location.origin) return;
      if (
        next.pathname === window.location.pathname &&
        next.search === window.location.search
      )
        return;
      start();
    };
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const hasServerAction = Array.from(form.elements).some(
        (element) =>
          element instanceof HTMLInputElement &&
          element.name.startsWith("$ACTION_"),
      );
      if (!hasServerAction) start();
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("popstate", start);
    return () => {
      if (fallbackTimer.current !== null)
        window.clearTimeout(fallbackTimer.current);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("popstate", start);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      data-active={active || undefined}
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 overflow-hidden opacity-0 transition-opacity duration-150 data-active:opacity-100"
    >
      <div className="navigation-progress-bar h-full origin-left bg-neutral-900 shadow-[0_0_10px_rgba(23,23,23,0.45)]" />
    </div>
  );
}
