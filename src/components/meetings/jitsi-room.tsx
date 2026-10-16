"use client";

import * as React from "react";
import { admitMeetingGuest, getWaitingMeetingGuest, markMeetingHostPresent } from "@/actions/meeting-presence";

type JitsiApi = { dispose: () => void; addEventListener: (event: string, callback: () => void) => void };
type JitsiConstructor = new (
  domain: string,
  options: {
    roomName: string;
    jwt?: string;
    parentNode: HTMLElement;
    width: string;
    height: string;
    userInfo: { displayName: string; email: string };
  },
) => JitsiApi;

declare global {
  interface Window {
    JitsiMeetExternalAPI?: JitsiConstructor;
  }
}

export function JitsiRoom({
  publicUrl,
  roomName,
  jwt,
  name,
  email,
  hostBookingId,
  guestPresenceToken,
}: {
  publicUrl: string;
  roomName: string;
  jwt?: string;
  name: string;
  email: string;
  hostBookingId?: string;
  guestPresenceToken?: string;
}) {
  const container = React.useRef<HTMLDivElement>(null);
  const [error, setError] = React.useState("");
  const [attempt, setAttempt] = React.useState(0);
  const [hostPresent, setHostPresent] = React.useState(!guestPresenceToken);
  const [guestAdmitted, setGuestAdmitted] = React.useState(!guestPresenceToken);
  const [waitingGuest, setWaitingGuest] = React.useState<string | null>(null);
  const [admitting, setAdmitting] = React.useState(false);
  const [admitError, setAdmitError] = React.useState("");

  React.useEffect(() => {
    if (!hostBookingId) return;
    let active = true;
    const check = async () => {
      try {
        const guest = await getWaitingMeetingGuest(hostBookingId);
        if (active) setWaitingGuest(guest?.name ?? null);
      } catch { /* Retry on the next poll. */ }
    };
    void check();
    const timer = window.setInterval(check, 3_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [hostBookingId]);

  React.useEffect(() => {
    if (!guestPresenceToken || (hostPresent && guestAdmitted)) return;
    let active = true;
    const check = async () => {
      try {
        const response = await fetch(`/api/bookings/manage/${encodeURIComponent(guestPresenceToken)}/host-presence`, { method: "POST", cache: "no-store" });
        if (!response.ok || !active) return;
        const state = await response.json() as { hostPresent?: boolean; admitted?: boolean; cancelled?: boolean };
        if (state.cancelled) setError("This meeting has been canceled.");
        else {
          setHostPresent(Boolean(state.hostPresent));
          setGuestAdmitted(Boolean(state.admitted));
        }
      } catch { /* Retry on the next poll. */ }
    };
    void check();
    const timer = window.setInterval(check, 5_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [guestPresenceToken, hostPresent, guestAdmitted]);

  React.useEffect(() => {
    if (guestPresenceToken && (!hostPresent || !guestAdmitted)) return;
    let disposed = false;
    let api: JitsiApi | null = null;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    const script = document.createElement("script");
    script.src = `${publicUrl}/external_api.js`;
    script.async = true;
    script.onload = () => {
      if (disposed) return;
      if (!container.current || !window.JitsiMeetExternalAPI) {
        setError("The video service did not initialize. Please retry.");
        return;
      }
      try {
        api = new window.JitsiMeetExternalAPI(new URL(publicUrl).host, {
          roomName,
          ...(jwt ? { jwt } : {}),
          parentNode: container.current,
          width: "100%",
          height: "100%",
          userInfo: { displayName: name, email },
        });
        if (hostBookingId) api.addEventListener("videoConferenceJoined", () => {
          void markMeetingHostPresent(hostBookingId);
          heartbeat = setInterval(() => void markMeetingHostPresent(hostBookingId), 30_000);
        });
      } catch {
        setError("Could not start the video call. Please try again.");
      }
    };
    script.onerror = () =>
      setError("The video service could not load. Check your connection and try again.");
    document.head.appendChild(script);
    return () => {
      disposed = true;
      if (heartbeat) clearInterval(heartbeat);
      api?.dispose();
      script.remove();
    };
  }, [publicUrl, roomName, jwt, name, email, attempt, hostBookingId, guestPresenceToken, hostPresent, guestAdmitted]);

  return (
    <div className="min-h-screen bg-[#0B1020] p-3 text-white sm:p-5">
      {hostBookingId && waitingGuest && (
        <div role="status" className="fixed right-5 top-5 z-50 w-[min(22rem,calc(100vw-2.5rem))] rounded-xl border border-neutral-200 bg-white p-4 text-foreground shadow-xl">
          <p className="font-semibold">Someone is waiting to join</p>
          <p className="mt-1 text-sm text-neutral-600">{waitingGuest}</p>
          <button type="button" disabled={admitting} className="mt-3 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" onClick={async () => {
            setAdmitting(true);
            setAdmitError("");
            try {
              const result = await admitMeetingGuest(hostBookingId);
              if (result.ok) setWaitingGuest(null);
              else setAdmitError(result.message ?? "Could not admit the guest.");
            } catch { setAdmitError("Could not admit the guest. Please retry."); }
            finally { setAdmitting(false); }
          }}>{admitting ? "Admitting…" : "Admit guest"}</button>
          {admitError && <p role="alert" className="mt-2 text-xs text-red-700">{admitError}</p>}
        </div>
      )}
      {error ? (
        <div role="alert" className="rounded-xl bg-red-950 p-4 text-sm">
          <p>{error}</p>
          <button type="button" className="mt-3 rounded-lg bg-white px-4 py-2 font-semibold text-black" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Retry video</button>
        </div>
      ) : guestPresenceToken && (!hostPresent || !guestAdmitted) ? (
        <div className="flex min-h-[calc(100dvh-2.5rem)] items-center justify-center">
          <div className="max-w-md rounded-2xl bg-white p-8 text-center text-foreground">
            <h1 className="text-xl font-bold">{hostPresent ? "Waiting for admission" : "Waiting for the host"}</h1>
            <p className="mt-2 text-sm text-neutral-600">{hostPresent ? "Your host has been notified. The video room will open when they admit you." : "The video room will open after your host joins and admits you."}</p>
          </div>
        </div>
      ) : (
        <div
          ref={container}
          className="h-[calc(100dvh-2.5rem)] min-h-96 w-full overflow-hidden rounded-xl"
        />
      )}
    </div>
  );
}
