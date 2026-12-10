import { type NextRequest } from "next/server";
import { getScope } from "@/lib/session";
import { findModule, isInternal } from "@/lib/modules";

function cell(value: unknown) {
  const text = String(value ?? "");
  return '"' + (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ workspace: string }> }) {
  const { workspace } = await params;
  const area = request.nextUrl.searchParams.get("area") ?? "workspace";
  const { db, operations } = await getScope(area, workspace);
  const kind = request.nextUrl.searchParams.get("kind");
  if (kind && !findModule(kind)) return new Response("Unknown record type", { status: 400 });
  const records = db.from("work_items").select("id,reference_no,kind,title,details,status,parent_id,created_at,due_at,amount,currency")
    .eq("workspace_id", workspace).order("created_at").order("id");
  const query = kind ? records.eq("kind", kind) : records;
  const lines = [["Reference", "ID", "Type", "Title", "Details", "Status", "Related record", "Created (UTC)", "Target (UTC)", "Amount", "Currency"].map(cell).join(",")];
  let offset = 0;
  const pageSize = 500;
  while (true) {
    const { data, error } = await query.range(offset, offset + pageSize - 1);
    if (error) return new Response("Could not export this workspace", { status: 500 });
    for (const row of data) {
      const module = findModule(row.kind);
      if (operations || (module && !isInternal(module) && row.status !== "Draft")) {
        lines.push([row.reference_no, row.id, row.kind, row.title, row.details, row.status, row.parent_id, row.created_at, row.due_at, row.amount, row.currency].map(cell).join(","));
      }
    }
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return new Response("\ufeff" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="nexovanta-workspace.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
