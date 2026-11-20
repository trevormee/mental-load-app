"use server";

import { z } from "zod";
import { requireUserId } from "@/lib/auth/session";
import { pushConfigured, sendPush } from "@/lib/push/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SettingsResult } from "./actions";

const subscriptionSchema = z.object({
  endpoint: z.url().max(2048).startsWith("https://"),
  keys: z.object({ p256dh: z.string().min(1).max(256), auth: z.string().min(1).max(256) }),
});
export type PushSubscriptionInput = z.input<typeof subscriptionSchema>;

/** Saves this browser's subscription for the signed-in user. */
export async function savePushSubscription(input: PushSubscriptionInput, userAgent: string): Promise<SettingsResult> {
  const { userId, supabase } = await requireUserId();
  if (!pushConfigured()) return { ok: false, message: "Notifications aren't set up on the server yet." };
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "This browser returned an invalid subscription." };
  const { endpoint, keys } = parsed.data;

  // A device belongs to whoever is signed in on it now: drop the endpoint from any other
  // account (e.g. after switching users on a shared iPad) so they stop getting this one's pushes.
  const admin = createAdminClient();
  await admin.from("push_subscriptions").delete().eq("endpoint", endpoint).neq("user_id", userId);

  // Replace (no client UPDATE grant): delete-then-insert keeps the row fresh.
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  const { error } = await supabase
    .from("push_subscriptions")
    .insert({ endpoint, p256dh: keys.p256dh, auth: keys.auth, user_agent: userAgent.slice(0, 512) || null });
  if (error) {
    console.error("save push subscription failed", error.code);
    return { ok: false, message: "Couldn't turn on notifications." };
  }
  return { ok: true };
}

export async function deletePushSubscription(endpoint: string): Promise<SettingsResult> {
  const { supabase } = await requireUserId();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) return { ok: false, message: "Couldn't turn off notifications." };
  return { ok: true };
}

/** Sends a test notification to this browser's subscription. */
export async function sendTestPush(endpoint: string): Promise<SettingsResult> {
  const { supabase } = await requireUserId();
  if (!pushConfigured()) return { ok: false, message: "Notifications aren't set up on the server yet." };
  const { data: sub } = await supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("endpoint", endpoint).maybeSingle();
  if (!sub) return { ok: false, message: "This device isn't subscribed. Turn notifications on first." };
  const res = await sendPush(sub, {
    title: "MindClear",
    body: "Notifications work. You'll get a morning summary on days with something to do.",
    url: "/review",
    tag: "test",
  });
  if (res === "gone") {
    await supabase.from("push_subscriptions").delete().eq("id", sub.id);
    return { ok: false, message: "This device's subscription expired. Turn notifications off and on again." };
  }
  return res === "sent" ? { ok: true } : { ok: false, message: "Sending failed. Try again in a minute." };
}
