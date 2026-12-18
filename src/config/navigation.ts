export type NavIconKey = "trophy" | "list-ordered" | "bar-chart" | "users" | "shield";

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconKey;
  adminOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Standings", href: "/", icon: "trophy" },
  { label: "My Board", href: "/board", icon: "list-ordered" },
  { label: "Insights", href: "/insights", icon: "bar-chart" },
  { label: "Castaways", href: "/castaways", icon: "users" },
  { label: "Admin", href: "/admin", icon: "shield", adminOnly: true },
];