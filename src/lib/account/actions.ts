"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { confirmsDelete, deleteErrorMessage, isDeleteErrorCode } from "@/lib/consultations/core";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type DeleteAccountState = { message: string | null };

const BUCKETS = ["avatars", "food-scans", "public-media", "private-documents"] as const;

/** Remove every file under <bucket>/<user id>/ (uploads always go in the uploader's own folder). */
async function removeUploads(userId: string) {
  const admin = createAdminClient();
  for (const bucket of BUCKETS) {
    const stack = [userId];
    while (stack.length) {
      const folder = stack.pop()!;
      const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 1000 });
      if (error || !data?.length) continue;
      const files = data.filter((e) => e.id).map((e) => `${folder}/${e.name}`);
      for (const e of data) if (!e.id) stack.push(`${folder}/${e.name}`);
      if (files.length) await admin.storage.from(bucket).remove(files);
    }
  }
}

/**
 * Delete the signed-in customer's account, after they typed DELETE. The database function
 * public.delete_my_account() refuses partner/admin accounts and accounts with an order on its way or
 * an upcoming consultation; otherwise it erases health data, addresses, chats and notifications, and
 * strips names and contact details from orders and consultations that must be kept. Then the
 * uploaded files and the sign-in itself are removed, and the person is signed out.
 */
export async function deleteAccount(_prev: DeleteAccountState, form: FormData): Promise<DeleteAccountState> {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (!confirmsDelete(form.get("confirm"))) return { message: 'Type DELETE in the box to confirm.' };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_my_account");
  if (error || !data?.[0]) {
    if (!isDeleteErrorCode(error?.message)) console.error("delete_my_account failed", error);
    return { message: deleteErrorMessage(error?.message) };
  }
  const keptProfile = Boolean(data[0].kept_profile);

  try {
    await removeUploads(session.userId);
  } catch (e) {
    console.error("deleteAccount: removing uploads failed", e);
  }
  const admin = createAdminClient();
  // With kept records (orders, consultations) the sign-in is soft-deleted: Supabase scrambles the
  // email and phone and blocks sign-in, and the anonymised records still point at it.
  const { error: authError } = await admin.auth.admin.deleteUser(session.userId, keptProfile);
  if (authError) console.error("deleteAccount: removing the sign-in failed", authError);

  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/welcome?deleted=1");
}
