"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { deletePushSubscription, savePushSubscription, sendTestPush } from "./pushActions";

type Status = "loading" | "unsupported" | "needs-install" | "denied" | "off" | "on";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

async function registration() {
  return (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
}

export function PushSettings({ configured }: { configured: boolean }) {
  const [status, setStatus] = useState<Status>("loading");
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) return setStatus(isIos() && !isStandalone() ? "needs-install" : "unsupported");
      if (Notification.permission === "denied") return setStatus("denied");
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      // Re-save an existing subscription so the server's copy matches this browser's
      // (e.g. after a failed save, or if the push service rotated it).
      if (sub && Notification.permission === "granted") {
        const res = await savePushSubscription(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }, navigator.userAgent);
        if (!res.ok) {
          setStatus("off");
          return;
        }
      }
      setEndpoint(sub?.endpoint ?? null);
      setStatus(sub ? "on" : "off");
    })().catch(() => setStatus("unsupported"));
  }, []);

  const turnOn = () =>
    start(async () => {
      setMessage(null);
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setStatus(permission === "denied" ? "denied" : "off");
          return;
        }
        const reg = await registration();
        await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }));
        const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
        const res = await savePushSubscription(json, navigator.userAgent);
        if (!res.ok) {
          setMessage({ ok: false, text: res.message });
          return;
        }
        setEndpoint(sub.endpoint);
        setStatus("on");
        setMessage({ ok: true, text: "Notifications are on for this device." });
      } catch {
        setMessage({ ok: false, text: "Couldn't turn on notifications in this browser." });
      }
    });

  const turnOff = () =>
    start(async () => {
      setMessage(null);
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint);
        await sub.unsubscribe().catch(() => undefined);
      }
      setEndpoint(null);
      setStatus("off");
      setMessage({ ok: true, text: "Notifications are off for this device." });
    });

  const test = () =>
    start(async () => {
      setMessage(null);
      if (!endpoint) return;
      const res = await sendTestPush(endpoint);
      setMessage(res.ok ? { ok: true, text: "Sent. It should arrive in a few seconds." } : { ok: false, text: res.message });
    });

  const btn = "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60";
  const primary = "rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60";

  return (
    <div className="mt-1 space-y-2 text-sm">
      <p className="text-slate-600">
        A morning summary (around 5–6 AM) on days with something due, a prep step to start, or something overdue. Each device is turned on
        separately.
      </p>
      {!configured ? (
        <p className="text-slate-500">Not set up on the server yet (VAPID keys are missing).</p>
      ) : status === "loading" ? (
        <p className="text-slate-500">Checking this device…</p>
      ) : status === "needs-install" ? (
        <p className="text-slate-700">
          On iPhone, notifications work only from the home-screen app.{" "}
          <Link href="/install" className="text-blue-700 underline">
            Add MindClear to your home screen
          </Link>
          , open it from there, then come back here.
        </p>
      ) : status === "unsupported" ? (
        <p className="text-slate-500">This browser doesn&apos;t support notifications.</p>
      ) : status === "denied" ? (
        <p className="text-slate-700">
          Notifications are blocked for MindClear. Allow them in your browser or iPhone settings (Settings → Notifications → MindClear), then reload
          this page.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {status === "off" ? (
            <button type="button" disabled={pending} onClick={turnOn} className={primary}>
              {pending ? "Turning on…" : "Turn on notifications"}
            </button>
          ) : (
            <>
              <span className="rounded-md bg-green-50 px-2 py-1 font-medium text-green-800">✓ On for this device</span>
              <button type="button" disabled={pending} onClick={test} className={btn}>
                Send a test
              </button>
              <button type="button" disabled={pending} onClick={turnOff} className={btn}>
                Turn off
              </button>
            </>
          )}
        </div>
      )}
      {message && (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-green-700" : "text-red-700"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
