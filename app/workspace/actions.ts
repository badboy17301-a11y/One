"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getScope, getSession } from "@/lib/session";
import { isReference } from "@/lib/customer";
import { findModule, isId, isInternal, type WorkItem } from "@/lib/modules";

const field = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

function fail(path: string, reason = "save"): never {
  redirect(path + "?error=" + reason);
}

export async function createOrganization(form: FormData) {
  const { db } = await getSession();
  const name = field(form, "name");
  if (name.length < 2 || name.length > 120) fail("/workspace", "name");
  const { data, error } = await db.rpc("create_workspace", { workspace_name: name, workspace_kind: "organization" });
  if (error || !data) fail("/workspace");
  redirect("/workspace/" + data);
}

export async function changeMember(area: string, workspace: string, mode: "add" | "change" | "remove", form: FormData) {
  const { db, base, role, space } = await getScope(area, workspace);
  if (role !== "owner" || space.kind !== "organization") notFound();
  const path = base + "/team";
  const user = field(form, "user");
  const access = field(form, "role");
  if ((!isId(user) && !(mode === "add" && isReference(user) && user.toUpperCase().startsWith("NX-USR-"))) || (mode !== "remove" && !["manager","member","viewer"].includes(access))) fail(path, "member");
  const filter = () => mode === "remove"
    ? db.from("workspace_members").delete().eq("workspace_id", workspace).eq("user_id", user).select("user_id").single()
    : db.from("workspace_members").update({ role: access }).eq("workspace_id", workspace).eq("user_id", user).select("user_id").single();
  const { error } = mode === "add"
    ? isId(user) ? await db.from("workspace_members").insert({ workspace_id: workspace, user_id: user, role: access })
      : await db.rpc("add_member_by_reference",{target:workspace,account_reference:user,member_role:access})
    : await filter();
  if (error) fail(path, "member");
  revalidatePath(path);
  redirect(path + "?saved=1");
}

function targetDate(value: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value + ":00+05:00");
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function createItem(area: string, workspace: string, kind: string, form: FormData) {
  const scope = await getScope(area, workspace);
  const module = findModule(kind);
  if (!module || !scope.canWrite || (!scope.operations && (isInternal(module) || !module.customerCreate))) notFound();
  const path = scope.base + "/" + kind;
  const title = field(form, "title");
  const details = field(form, "details");
  const parent = field(form, "parent");
  const service = field(form, "service");
  const site = field(form, "site");
  const date = field(form, "due");
  const due = targetDate(date);
  const amount = field(form, "amount");
  const currency = field(form, "currency");
  const usesAmount = ["quotations", "payments", "orders"].includes(kind);
  if (title.length < 3 || title.length > 160 || details.length < 3 || details.length > 8000 ||
      (parent && !isId(parent)) || (service && !isId(service)) || (site && !isId(site)) || (date && !due) ||
      (kind === "payments" && !amount) ||
      (amount && (!scope.operations || !usesAmount || !/^\d{1,12}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 ||
      !["PKR","USD","GBP","EUR"].includes(currency)))) fail(path, "fields");
  const { data, error } = await scope.db.from("work_items").insert({
    workspace_id: workspace, kind, title, details, parent_id: parent || null,
    service_id: service || null, site_id: site || null,
    due_at: scope.operations || kind === "meetings" ? due : null,
    amount: amount || null, currency: amount ? currency : null,
  }).select("id").single();
  if (error || !data) fail(path);
  redirect(path + "/" + data.id + "?saved=1");
}

async function itemScope(area: string, workspace: string, kind: string, id: string) {
  const scope = await getScope(area, workspace);
  const module = findModule(kind);
  if (!scope.canWrite || !module || (!scope.operations && isInternal(module)) || !isId(id)) notFound();
  const { data, error } = await scope.db.from("work_items").select("*").eq("workspace_id", workspace).eq("kind", kind).eq("id", id).maybeSingle();
  if (error || !data) notFound();
  return { ...scope, module, item: data as WorkItem, path: scope.base + "/" + kind + "/" + id };
}

export async function updateStatus(area: string, workspace: string, kind: string, id: string, form: FormData) {
  const { db, path, module, item, operations } = await itemScope(area, workspace, kind, id);
  const status = field(form, "status");
  if (!module.states.includes(status) || (!operations && !module.customerTransitions.some(([from, to]) => from === item.status && to === status))) fail(path, "status");
  const { error } = await db.from("work_items").update({ status }).eq("id", id).eq("status", item.status).select("id").single();
  if (error) fail(path, "status");
  revalidatePath(path);
  redirect(path + "?saved=1");
}

export async function editItem(area: string, workspace: string, kind: string, id: string, form: FormData) {
  const { db, path, operations } = await itemScope(area, workspace, kind, id);
  if (!operations) notFound();
  const title = field(form, "title");
  const details = field(form, "details");
  const input = field(form, "due");
  const date = targetDate(input);
  if (title.length < 3 || title.length > 160 || details.length < 3 || details.length > 8000 || (input && !date)) fail(path, "fields");
  const { error } = await db.from("work_items").update({ title, details, due_at: date }).eq("id", id)
    .eq("updated_at", field(form, "version")).select("id").single();
  if (error) fail(path, "save");
  revalidatePath(path);
  redirect(path + "?saved=1");
}

export async function addNote(area: string, workspace: string, kind: string, id: string, form: FormData) {
  const { db, path, operations } = await itemScope(area, workspace, kind, id);
  const body = field(form, "body");
  if (!body || body.length > 4000) fail(path, "fields");
  const { error } = await db.from("work_notes").insert({ item_id: id, body, internal: operations && form.get("internal") === "on" });
  if (error) fail(path);
  revalidatePath(path);
  redirect(path + "?saved=1");
}

const extensions: Record<string, string> = {
  "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
};

export async function uploadFile(area: string, workspace: string, kind: string, id: string, form: FormData) {
  const { db, path, item, operations } = await itemScope(area, workspace, kind, id);
  const proof = kind === "payments" && !operations && ["Awaiting payment","Correction required"].includes(item.status);
  const attachment = (operations && ["documents","contracts","quotations"].includes(kind)) ||
    (kind === "documents" && item.status === "Available") || (kind === "contracts" && ["Sent for review","Under review"].includes(item.status));
  if (!proof && !attachment) notFound();
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || file.size > 3145728 || !extensions[file.type]) fail(path, "file");
  const label = file.name.replace(/\.[^.]+$/, "").replace(/[^a-z0-9_-]+/gi, "-").slice(0, 85) || "attachment";
  const object = id + "/" + crypto.randomUUID() + "-" + label + "." + extensions[file.type];
  const bucket = db.storage.from("workspace-files");
  const uploaded = await bucket.upload(object, file, { contentType: file.type, upsert: false });
  if (uploaded.error) fail(path, "file");
  if (proof) {
    const { error } = await db.from("work_items").update({ status: "Proof submitted", proof_path: object })
      .eq("id", id).eq("status", item.status).select("id").single();
    if (error) {
      await bucket.remove([object]);
      fail(path, "status");
    }
  } else {
    await db.from("work_notes").insert({ item_id: id, body: "Attachment added: " + label + "." + extensions[file.type] });
  }
  revalidatePath(path);
  redirect(path + "?saved=1");
}

export async function saveOrganization(workspace: string, form: FormData) {
  const { db, base, role, space } = await getScope("workspace", workspace);
  if (role !== "owner" || space.kind !== "organization") notFound();
  const path = base + "/organization";
  const industry = field(form, "industry");
  const contact_email = field(form, "contact_email");
  const contact_phone = field(form, "contact_phone");
  const city = field(form, "city");
  const country = field(form, "country");
  const limits: [string, number, number][] = [[industry,2,120],[contact_email,3,254],[contact_phone,7,32],[city,2,100],[country,2,100]];
  if (limits.some(([value,min,max]) => value && (value.length<min || value.length>max)) ||
    (contact_email && !/^[^\s@]+@[^\s@]+$/.test(contact_email)) ||
    (contact_phone && !/^\+?[0-9 ()-]{7,32}$/.test(contact_phone))) fail(path,"fields");
  const { error } = await db.from("workspaces").update({
    industry: industry || null, contact_email: contact_email || null, contact_phone: contact_phone || null,
    city: city || null, country: country || null,
  }).eq("id",workspace).select("id").single();
  if (error) fail(path);
  revalidatePath(path);
  redirect(path + "?saved=1");
}
