import type React from "react";
import { Building2, CreditCard, Cpu, ShieldCheck } from "lucide-react";

export type SuperAdminTab = "companies" | "subscriptions" | "devices" | "audit";

interface NavItem {
  id: SuperAdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

/** The console menu: only pages that show real data. */
export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Manage",
    items: [
      { id: "companies", label: "Companies", icon: Building2 },
      { id: "subscriptions", label: "Subscriptions", icon: CreditCard },
      { id: "devices", label: "Devices", icon: Cpu },
      { id: "audit", label: "Activity log", icon: ShieldCheck },
    ],
  },
];

export const PAGE_TEXT: Record<SuperAdminTab, { title: string; description: string }> = {
  companies: { title: "Companies", description: "Add, suspend and reactivate the companies that use BioTrack." },
  subscriptions: { title: "Subscriptions", description: "Plans and company subscriptions. A company is suspended the day after its subscription ends." },
  devices: { title: "Devices", description: "Every registered terminal, in every company." },
  audit: { title: "Activity log", description: "The latest 200 sign-ins and changes, across all companies." },
};
