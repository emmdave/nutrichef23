import { NextResponse, type NextRequest } from "next/server";
import { checkAccess } from "@/lib/auth/session";
import { isUuid } from "@/lib/cart/core";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Opens one private verification document for a reviewer. The database checks the reviewer may see
// it (verification admin, not their own, a path on that application) and logs the view; only then
// does the server make a signed link that works for 60 seconds, and the browser is sent to it.
// Nothing here is cached, so every open is a fresh, logged view.
export async function GET(request: NextRequest) {
  const access = await checkAccess("admin", "verification");
  if (!access.ok) return new NextResponse("Not allowed", { status: 403 });

  const params = request.nextUrl.searchParams;
  const app = params.get("app");
  const doc = params.get("doc");
  const path = params.get("path");
  const supabase = await createClient();
  const { data, error } = doc
    ? isUuid(doc)
      ? await supabase.rpc("admin_document_path", { p_document_id: doc })
      : { data: null, error: { message: "document_missing" } }
    : app && isUuid(app) && path && path.length < 300
      ? await supabase.rpc("admin_document_path", { p_application_id: app, p_path: path })
      : { data: null, error: { message: "document_missing" } };
  if (error || !data) return new NextResponse("Document not found", { status: 404 });

  let signed: string | null = null;
  try {
    const admin = createAdminClient();
    const result = await admin.storage.from("private-documents").createSignedUrl(data, 60);
    signed = result.data?.signedUrl ?? null;
  } catch {
    return new NextResponse("Documents can't be opened yet: SUPABASE_SECRET_KEY isn't set on the server.", { status: 503 });
  }
  if (!signed) return new NextResponse("The file is missing from storage.", { status: 404 });
  const res = NextResponse.redirect(signed);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
