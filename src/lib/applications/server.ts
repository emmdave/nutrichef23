import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ApplicableRole } from "@/lib/roles";
import { parseDetails, parseDocuments, type StoredDocument } from "./core";

export type Application = {
  id: string;
  reference: string;
  role: ApplicableRole;
  status: string;
  fullName: string;
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  address: string | null;
  details: Record<string, string>;
  payout: { bank_name: string; account_number: string; account_name: string } | null;
  documents: StoredDocument[];
  reviewNote: string | null;
  submittedAt: string | null;
};

/**
 * The applicant's current application for a role: the open one, else the most recent closed one
 * (rejected or expired). Read as the applicant, so row-level security keeps it to their own.
 */
export async function getApplication(userId: string, role: ApplicableRole): Promise<Application | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("role_applications")
    .select("id, reference, role, status, full_name, phone, email, date_of_birth, address, details, documents, review_note, submitted_at, created_at")
    .eq("user_id", userId)
    .eq("role", role)
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) throw new Error(`Could not load your application: ${error.message}`);
  const rows = data ?? [];
  const row = rows.find((r) => r.status !== "rejected" && r.status !== "expired") ?? rows[0];
  if (!row) return null;

  const rawDetails = row.details && typeof row.details === "object" && !Array.isArray(row.details) ? row.details : {};
  const payoutRaw = parseDetails((rawDetails as Record<string, unknown>).payout);
  return {
    id: row.id,
    reference: row.reference,
    role,
    status: row.status,
    fullName: row.full_name,
    phone: row.phone,
    email: row.email,
    dateOfBirth: row.date_of_birth,
    address: row.address,
    details: parseDetails(rawDetails),
    payout: payoutRaw.account_number
      ? { bank_name: payoutRaw.bank_name ?? "", account_number: payoutRaw.account_number, account_name: payoutRaw.account_name ?? "" }
      : null,
    documents: parseDocuments(row.documents),
    reviewNote: row.review_note,
    submittedAt: row.submitted_at,
  };
}
