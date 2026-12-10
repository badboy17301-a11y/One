export const staffLabels = {
  super_admin: "Super Admin",
  admin: "Administrator",
  operator: "Operator",
};

export type StaffRole = keyof typeof staffLabels;
export const canAudit = (role?: StaffRole) => role === "admin" || role === "super_admin";

export const isReference = (value: string) => /^NX-[A-Z]{2,4}-\d{6,19}$/i.test(value);

export type CustomerProfile = {
  user_id: string;
  reference_no: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  account_type: "individual" | "organization";
  city: string | null;
  country: string | null;
};

export type Service = {
  id: string;
  reference_no: string;
  slug: string;
  name: string;
  description: string;
};

export const serviceFields = "id,reference_no,slug,name,description";
