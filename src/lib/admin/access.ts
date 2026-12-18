// Who may open which part of the admin. This only decides what the interface shows:
// the database enforces the same rules with Row Level Security (database/0001_andressco_core.sql).
export const ADMIN_ROLES = ["super_admin", "admin", "editor", "order_manager"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: "Super admin",
  admin: "Admin",
  editor: "Editor",
  order_manager: "Order manager",
};

export function parseAdminRole(value: unknown): AdminRole | null {
  return ADMIN_ROLES.find((role) => role === value) ?? null;
}

const EVERYONE = ADMIN_ROLES;
const CATALOG: readonly AdminRole[] = ["super_admin", "admin", "editor"];
const ORDERS: readonly AdminRole[] = ["super_admin", "admin", "order_manager"];
const STORE: readonly AdminRole[] = ["super_admin", "admin"];
const OWNER: readonly AdminRole[] = ["super_admin"];

export type AdminSectionKey =
  | "overview"
  | "products"
  | "categories"
  | "brands"
  | "inventory"
  | "orders"
  | "customers"
  | "shop-pages"
  | "media"
  | "discounts"
  | "reviews"
  | "analytics"
  | "settings"
  | "admin-management";

export type AdminSection = {
  key: AdminSectionKey;
  label: string;
  roles: readonly AdminRole[];
  /** Set once the section's pages exist; sections without it are listed but not clickable. */
  to?: "/admin" | "/products" | "/categories" | "/brands" | "/inventory" | "/orders";
};

export const ADMIN_SECTIONS: readonly AdminSection[] = [
  { key: "overview", label: "Overview", roles: EVERYONE, to: "/admin" },
  { key: "products", label: "Products", roles: CATALOG, to: "/products" },
  { key: "categories", label: "Categories", roles: CATALOG, to: "/categories" },
  { key: "brands", label: "Brands", roles: CATALOG, to: "/brands" },
  // Everyone may look at inventory; the order manager is the read-only Viewer (src/lib/admin/inventory.ts).
  { key: "inventory", label: "Inventory", roles: EVERYONE, to: "/inventory" },
  { key: "orders", label: "Orders", roles: ORDERS, to: "/orders" },
  { key: "customers", label: "Customers", roles: ORDERS },
  { key: "shop-pages", label: "Shop Pages", roles: CATALOG },
  { key: "media", label: "Media Library", roles: CATALOG },
  { key: "discounts", label: "Discounts", roles: STORE },
  { key: "reviews", label: "Reviews", roles: CATALOG },
  { key: "analytics", label: "Analytics", roles: STORE },
  { key: "settings", label: "Settings", roles: STORE },
  { key: "admin-management", label: "Admin Management", roles: OWNER },
];

export function canAccessSection(role: AdminRole, key: AdminSectionKey): boolean {
  return ADMIN_SECTIONS.some((section) => section.key === key && section.roles.includes(role));
}

export function sectionsForRole(role: AdminRole): AdminSection[] {
  return ADMIN_SECTIONS.filter((section) => section.roles.includes(role));
}
