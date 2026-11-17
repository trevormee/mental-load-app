import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

/** Service-role client: bypasses RLS. Test setup/inspection only. */
export const admin = (): SupabaseClient => createClient(url(), process.env.SUPABASE_SERVICE_ROLE_KEY!, noSession);
/** Signed-out client. */
export const anon = (): SupabaseClient => createClient(url(), process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, noSession);

export interface TestUser {
  id: string;
  email: string;
  name: string;
  householdId: string;
  client: SupabaseClient;
}

const created: { users: string[]; households: Set<string> } = { users: [], households: new Set() };

export async function createUser(name: string, fixedEmail?: string): Promise<TestUser> {
  const email = fixedEmail ?? `${name.toLowerCase()}-${randomUUID()}@test.local`;
  const password = `pw-${randomUUID()}`;
  const db = admin();
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: name },
  });
  if (error) throw error;
  const id = data.user.id;
  created.users.push(id);

  const client = anon();
  const signIn = await client.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;

  const { data: profile, error: pErr } = await db.from("profiles").select("household_id").eq("id", id).single();
  if (pErr) throw pErr;
  created.households.add(profile.household_id);
  return { id, email, name, householdId: profile.household_id, client };
}

/** Moves `user` into `householdId` (what Phase 4 invites will do) and drops their old household. */
export async function joinHousehold(user: TestUser, householdId: string): Promise<void> {
  const db = admin();
  const old = user.householdId;
  const { error } = await db.from("profiles").update({ household_id: householdId }).eq("id", user.id);
  if (error) throw error;
  await db.from("households").delete().eq("id", old);
  user.householdId = householdId;
}

export interface World {
  alice: TestUser;
  bob: TestUser; // same household as alice
  eve: TestUser; // outsider
}

export async function createWorld(): Promise<World> {
  const alice = await createUser("Alice");
  const bob = await createUser("Bob");
  const eve = await createUser("Eve");
  await joinHousehold(bob, alice.householdId);
  return { alice, bob, eve };
}

export async function cleanup(): Promise<void> {
  const db = admin();
  for (const id of created.users.splice(0)) await db.auth.admin.deleteUser(id);
  const ids = [...created.households];
  created.households.clear();
  if (ids.length) await db.from("households").delete().in("id", ids);
}

/** Hat id by name in the caller's household. */
export async function hatId(user: TestUser, name: string): Promise<string> {
  const { data, error } = await user.client.from("hats").select("id").eq("name", name).single();
  if (error) throw error;
  return data.id;
}

/** Unwraps a Supabase result, failing the test on error. */
export function ok<T>(res: { data: T; error: unknown }): NonNullable<T> {
  if (res.error) throw new Error(`Expected success, got: ${JSON.stringify(res.error)}`);
  return res.data as NonNullable<T>;
}

export interface NewItem {
  type?: string;
  title?: string;
  hat_id: string;
  visibility?: "private" | "shared";
  start_date?: string | null;
  [k: string]: unknown;
}

/** Inserts an item as `user` (defaults: dated event) and returns its row. */
export async function insertItem(user: TestUser, item: NewItem) {
  return ok(
    await user.client
      .from("items")
      .insert({ type: "event", title: "Test item", start_date: "2026-12-01", ...item })
      .select()
      .single(),
  ) as { id: string; visibility: string; owner_id: string; household_id: string };
}
