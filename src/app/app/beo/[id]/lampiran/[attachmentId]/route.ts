import { NextResponse, type NextRequest } from "next/server";
import { getContext } from "@/lib/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Download of one attachment: a short-lived signed URL, created as the signed-in user, so the row
 * and the storage object policies both decide. Old (replaced) files download the same way.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/app/beo/[id]/lampiran/[attachmentId]">) {
  const { id, attachmentId } = await params;
  if (!UUID.test(id) || !UUID.test(attachmentId)) return new NextResponse("Not found", { status: 404 });
  const ctx = await getContext();
  const { data } = await ctx.supabase
    .from("beo_attachments")
    .select("storage_path, file_name")
    .eq("id", attachmentId)
    .eq("beo_id", id)
    .maybeSingle();
  if (!data) return new NextResponse("Not found", { status: 404 });
  const inline = request.nextUrl.searchParams.get("inline") === "1";
  const { data: signed } = await ctx.supabase.storage
    .from("beo-attachments")
    .createSignedUrl(data.storage_path, 60, inline ? undefined : { download: data.file_name });
  if (!signed?.signedUrl) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(signed.signedUrl);
}
