import { type NextRequest, NextResponse } from "next/server";
import { isId } from "@/lib/modules";
import { getSession } from "@/lib/session";

export async function GET(_: NextRequest, { params }: { params: Promise<{ item: string; file: string }> }) {
  const { item, file } = await params;
  if (!isId(item) || !/^[a-zA-Z0-9._-]{1,160}$/.test(file)) return new Response("File not found", { status: 404 });
  const { db } = await getSession();
  const { data, error } = await db.storage.from("workspace-files").createSignedUrl(item + "/" + file, 60, {
    download: file.replace(/^[a-f0-9-]{36}-/, ""),
  });
  if (error || !data) return new Response("File not found", { status: 404 });
  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
