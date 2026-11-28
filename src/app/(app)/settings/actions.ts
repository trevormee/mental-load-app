"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUserId } from "@/lib/auth/session";
import { THEMES, type Theme } from "@/lib/theme";
import { ITEM_TYPES } from "@/lib/items/input";

export type SettingsResult = { ok: true } | { ok: false; message: string };

function revalidateAll() {
  // Hats and names appear on most pages.
  revalidatePath("/", "layout");
}

function fail(code: string | undefined, fallback: string): SettingsResult {
  if (code) console.error("settings action failed", code);
  switch (code) {
    case "42501":
      return { ok: false, message: "You don't have permission to change that." };
    case "23505":
      return { ok: false, message: "You already have a hat with that name." };
    default:
      return { ok: false, message: fallback };
  }
}

const nameSchema = z.string().trim().min(1, "Enter a name").max(60, "Keep it under 60 characters");

export async function updateDisplayName(name: string): Promise<SettingsResult> {
  const { userId, supabase } = await requireUserId();
  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const { error } = await supabase.from("profiles").update({ display_name: parsed.data }).eq("id", userId);
  if (error) return fail(error.code, "Couldn't save your name.");
  revalidateAll();
  return { ok: true };
}

export async function updateTheme(theme: Theme): Promise<SettingsResult> {
  const { userId, supabase } = await requireUserId();
  const parsed = z.enum(THEMES).safeParse(theme);
  if (!parsed.success) return { ok: false, message: "Pick light, dark or system." };
  const { error } = await supabase.from("profiles").update({ theme: parsed.data }).eq("id", userId);
  if (error) return fail(error.code, "Couldn't save your theme.");
  revalidateAll();
  return { ok: true };
}

const newItemDefaultsSchema = z.object({
  type: z.enum(ITEM_TYPES).nullable(),
  hatId: z.uuid().nullable(),
});
export type NewItemDefaults = z.infer<typeof newItemDefaultsSchema>;

export async function updateNewItemDefaults(input: NewItemDefaults): Promise<SettingsResult> {
  const { userId, supabase } = await requireUserId();
  const parsed = newItemDefaultsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Pick a type and hat from the lists." };
  const { type, hatId } = parsed.data;
  if (hatId) {
    // RLS only returns my household's hats.
    const { data, error } = await supabase.from("hats").select("id").eq("id", hatId).maybeSingle();
    if (error) return fail(error.code, "Couldn't save your defaults.");
    if (!data) return { ok: false, message: "That hat no longer exists." };
  }
  const { error } = await supabase
    .from("profiles")
    .update({ default_item_type: type, default_hat_id: hatId })
    .eq("id", userId);
  if (error) return fail(error.code, "Couldn't save your defaults.");
  revalidatePath("/items/new");
  return { ok: true };
}

const hatSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Enter a hat name").max(30, "Keep hat names under 30 characters"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a color"),
  icon: z.string().trim().max(16, "Pick one emoji").nullish(),
  showColor: z.boolean().default(true),
  infoOnly: z.boolean().default(false),
  defaultVisibility: z.enum(["private", "shared"]),
});
export type HatInput = z.input<typeof hatSchema>;

export async function saveHat(input: HatInput): Promise<SettingsResult> {
  const { userId, supabase } = await requireUserId();
  const parsed = hatSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const h = parsed.data;
  const row = {
    name: h.name,
    color: h.color.toLowerCase(),
    icon: h.icon ? h.icon : null,
    show_color: h.showColor,
    info_only: h.infoOnly,
    default_visibility: h.defaultVisibility,
  };

  if (h.id) {
    const { data, error } = await supabase.from("hats").update(row).eq("id", h.id).select("id");
    if (error) return fail(error.code, "Couldn't save the hat.");
    if (!data.length) return { ok: false, message: "That hat no longer exists." };
  } else {
    const [profile, last] = await Promise.all([
      supabase.from("profiles").select("household_id").eq("id", userId).single(),
      supabase.from("hats").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (profile.error) return fail(profile.error.code, "Couldn't add the hat.");
    const { error } = await supabase
      .from("hats")
      .insert({ ...row, household_id: profile.data.household_id, sort_order: (last.data?.sort_order ?? 0) + 1 });
    if (error) return fail(error.code, "Couldn't add the hat.");
  }
  revalidateAll();
  return { ok: true };
}

/** Deletes a hat only if no item uses it (the FK refuses otherwise). */
export async function deleteHat(id: string): Promise<SettingsResult> {
  const { supabase } = await requireUserId();
  const { error } = await supabase.from("hats").delete().eq("id", id);
  if (error?.code === "23503") {
    // Items the caller can't see (a partner's private items) also count, so say "items" generically.
    return { ok: false, message: "Items still use this hat. Move them to another hat first." };
  }
  if (error) return fail(error.code, "Couldn't delete the hat.");
  revalidateAll();
  return { ok: true };
}
