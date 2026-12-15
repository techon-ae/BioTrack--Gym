import { Banknote,
  BarChart3,
  Binary,
  Building2,
  Clock,
  Cpu,
  FolderKanban,
  History,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Tag,
  Users,
  Users2,
  UserCog,
  Zap,
  type LucideIcon,
  IdCard,
  ClipboardList,
  Layers,
  Wallet,
  Percent,
  Package,
  Boxes,
  Truck,
  PackagePlus,
  DoorOpen,
  MapPin,
  Clock3,
} from "lucide-react";

export interface PageMeta {
  /** Group the page sits in (the middle crumb of the breadcrumb). */
  section: string;
  /** Icon of the page-header tile. */
  icon: LucideIcon;
}

/** Where each page lives and which icon it wears. The sidebar uses the same sections. */
export const PAGE_META: Record<string, PageMeta> = {
  dashboard: { section: "Overview", icon: LayoutDashboard },
  punches: { section: "Overview", icon: Zap },
  branches: { section: "Organization", icon: Building2 },
  departments: { section: "Organization", icon: Users2 },
  designations: { section: "Organization", icon: Tag },
  memberships: { section: "Gym", icon: IdCard },
  payments: { section: "Gym", icon: Banknote },
  plans: { section: "Gym", icon: ClipboardList },
  "plan-groups": { section: "Gym", icon: Layers },
  "payment-methods": { section: "Gym", icon: Wallet },
  discounts: { section: "Gym", icon: Percent },
  doors: { section: "Devices", icon: DoorOpen },
  areas: { section: "Devices", icon: MapPin },
  timezones: { section: "Devices", icon: Clock3 },
  products: { section: "Inventory", icon: Package },
  "product-groups": { section: "Inventory", icon: Boxes },
  suppliers: { section: "Inventory", icon: Truck },
  "stock-invoices": { section: "Inventory", icon: PackagePlus },
  members: { section: "Workforce", icon: Users },
  groups: { section: "Workforce", icon: FolderKanban },
  pins: { section: "Workforce", icon: Binary },
  devices: { section: "Devices", icon: Cpu },
  reports: { section: "Reports", icon: BarChart3 },
  settings: { section: "Settings", icon: Settings },
  users: { section: "Settings", icon: UserCog },
  permissions: { section: "Settings", icon: ShieldCheck },
  audit: { section: "Settings", icon: History },
  display: { section: "Settings", icon: Clock },
  company: { section: "Settings", icon: Building2 },
  profile: { section: "Account", icon: UserCog },
};

export const FALLBACK_META: PageMeta = { section: "Overview", icon: LayoutDashboard };
