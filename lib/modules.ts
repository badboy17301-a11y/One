import catalog from "./modules.json";

export const modules = catalog;
export type Module = (typeof modules)[number];
export const groups = {
  delivery: "Delivery",
  commercial: "Commercial",
  ecosystem: "Talent & learning",
  collaboration: "Collaboration",
  internal: "Internal operations",
};
export const isInternal = (module: Module) => module.group === "internal";
export const findModule = (kind: string) => modules.find((module) => module.kind === kind);

export type WorkItem = {
  id: string;
  workspace_id: string;
  reference_no: string;
  service_id: string | null;
  site_id: string | null;
  kind: string;
  title: string;
  details: string;
  status: string;
  created_at: string;
  due_at: string | null;
  amount: number | null;
  currency: string | null;
  parent_id: string | null;
  proof_path: string | null;
};

export type Workspace = { id: string; reference_no: string; name: string; kind: "personal" | "organization" };
export type Membership = { user_id: string; role: "owner" | "manager" | "member" | "viewer"; workspaces: Workspace };

export const isId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function money(item: Pick<WorkItem, "amount" | "currency">) {
  if (item.amount === null || !item.currency) return null;
  return Intl.NumberFormat("en-PK", { style: "currency", currency: item.currency }).format(item.amount);
}

export const formatDate = (value: string) => Intl.DateTimeFormat("en-PK", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi",
}).format(new Date(value));
