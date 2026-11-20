import "server-only";
import webpush from "web-push";
import type { PushMessage } from "./daily";

/**
 * Web push via VAPID. Keys: `npx web-push generate-vapid-keys`.
 * NEXT_PUBLIC_VAPID_PUBLIC_KEY is public by design (browsers need it to subscribe);
 * VAPID_PRIVATE_KEY is server-only.
 */
export function pushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let configured = false;
function configure() {
  if (configured) return;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) throw new Error("Push isn't set up (VAPID keys missing)");
  // Push services (notably Apple's) require a contact; a URL works as well as a mailto.
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://mindclear.app", publicKey, privateKey);
  configured = true;
}

export interface StoredSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type SendResult = "sent" | "gone" | "failed";

/** "gone" means the browser unsubscribed (404/410): delete the row. */
export async function sendPush(sub: StoredSubscription, msg: PushMessage): Promise<SendResult> {
  configure();
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(msg),
      { TTL: 12 * 60 * 60, urgency: "normal", topic: msg.tag.slice(0, 32).replace(/[^A-Za-z0-9_-]/g, "") },
    );
    return "sent";
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("push send failed", status ?? (err as Error).message);
    return "failed";
  }
}
