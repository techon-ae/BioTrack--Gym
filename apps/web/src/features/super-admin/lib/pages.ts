import type React from "react";
import { Building2, Cpu, ShieldCheck } from "lucide-react";

export type SuperAdminTab = "companies" | "devices" | "audit";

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
      { id: "devices", label: "Devices", icon: Cpu },
      { id: "audit", label: "Activity log", icon: ShieldCheck },
    ],
  },
];

export const PAGE_TEXT: Record<SuperAdminTab, { title: string; description: string }> = {
  companies: { title: "Companies", description: "Add and edit the companies that use BioTrack Gym: limits, price and end date." },
  devices: { title: "Devices", description: "Every registered terminal, in every company." },
  audit: { title: "Activity log", description: "The latest 200 sign-ins and changes, across all companies." },
};
