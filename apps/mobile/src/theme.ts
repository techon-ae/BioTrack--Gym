/** The web app's design tokens (apps/web/src/index.css). Change them there and here together. */
export const colors = {
  primary: "#2f6bff",
  primaryLight: "#5b8cff",
  primarySoft: "#e8efff",
  primaryBorder: "#c3d4ff",
  page: "#edf0f8",
  surface: "#ffffff",
  panel: "#eceef1",
  line: "#e3e6ea",
  rowHover: "#f4f5f7",
  ink: "#111827",
  ink2: "#6b7280",
  ink3: "#9ca3af",
  brandInk: "#14103a",
  ok: "#047857",
  okSoft: "#ecfdf5",
  warn: "#b45309",
  warnSoft: "#fffbeb",
  bad: "#b91c1c",
  badSoft: "#fef2f2",
  info: "#1d4ed8",
  infoSoft: "#eff6ff",
} as const;

export const gradients = {
  button: [colors.primaryLight, colors.primary],
  featured: ["#1f4fe0", "#2f6bff", "#6a9bff"],
  glass: ["#e4dbff", "#d3f1fa", "#ffffff"],
} as const;

export const radius = { control: 999, field: 14, tile: 18, panel: 24 } as const;

export const font = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
} as const;

export const shadow = {
  card: { boxShadow: "0px 1px 2px rgba(17,17,20,0.04), 0px 8px 24px -12px rgba(17,17,20,0.12)" },
  glow: { boxShadow: "0px 0px 0px 1px rgba(47,107,255,0.25), 0px 6px 22px -4px rgba(47,107,255,0.6)" },
  float: { boxShadow: "0px 2px 4px rgba(17,17,20,0.06), 0px 18px 40px -16px rgba(17,17,20,0.28)" },
} as const;
