"use client";

import * as React from "react";
import Script from "next/script";

type TurnstileApi = {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export function TurnstileWidget({
  siteKey,
  onToken,
  resetSignal,
  action = "lead_form",
}: {
  siteKey: string;
  onToken: (token: string) => void;
  resetSignal: number;
  action?: string;
}) {
  const container = React.useRef<HTMLDivElement>(null);
  const widgetId = React.useRef<string | null>(null);
  const onTokenRef = React.useRef(onToken);
  const [loaded, setLoaded] = React.useState(false);
  React.useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);
  React.useEffect(() => {
    if (!loaded || !container.current || !window.turnstile) return;
    widgetId.current = window.turnstile.render(container.current, {
      sitekey: siteKey,
      action,
      callback: (token) => onTokenRef.current(token),
      "expired-callback": () => onTokenRef.current(""),
      "error-callback": () => onTokenRef.current(""),
    });
    return () => {
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [action, loaded, siteKey]);
  React.useEffect(() => {
    if (resetSignal && widgetId.current)
      window.turnstile?.reset(widgetId.current);
  }, [resetSignal]);
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setLoaded(true)}
      />
      <div ref={container} aria-label="Spam protection verification" />
    </>
  );
}
