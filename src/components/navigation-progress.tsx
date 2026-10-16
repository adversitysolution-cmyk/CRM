"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { navigationStore } from "@/lib/navigation-store";

export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [active, setActive] = useState(false);
  const startedAt = useRef(0);
  const fallbackTimer = useRef<number | null>(null);

  useEffect(() => {
    // A page that was clicked earlier can finish after a newer click. Only the page we are
    // actually heading to may end the loading state, otherwise the sidebar flickers back.
    const heading = navigationStore.get();
    if (heading && heading.split("?")[0] !== pathname) return;
    const finish = () => {
      if (fallbackTimer.current !== null)
        window.clearTimeout(fallbackTimer.current);
      const elapsed = Date.now() - startedAt.current;
      const delay = Math.max(0, 180 - elapsed);
      window.setTimeout(() => setActive(false), delay);
      navigationStore.set(null);
    };
    finish();
  }, [pathname, searchParams]);

  useEffect(() => {
    const start = (target?: string) => {
      startedAt.current = Date.now();
      setActive(true);
      if (target) navigationStore.set(target);
      if (fallbackTimer.current !== null)
        window.clearTimeout(fallbackTimer.current);
      // Never leave the UI stuck in "loading" if a navigation silently fails.
      fallbackTimer.current = window.setTimeout(() => {
        setActive(false);
        navigationStore.set(null);
      }, 15_000);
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
      start(next.pathname + next.search);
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
    const onPop = () => start();
    window.addEventListener("popstate", onPop);
    return () => {
      if (fallbackTimer.current !== null)
        window.clearTimeout(fallbackTimer.current);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      data-active={active || undefined}
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden opacity-0 transition-opacity duration-150 data-active:opacity-100"
    >
      <div className="navigation-progress-bar h-full origin-left bg-brand shadow-[0_0_10px_rgba(18,18,200,0.5)]" />
    </div>
  );
}
