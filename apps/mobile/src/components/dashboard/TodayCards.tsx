/** The top of the dashboard: who is in today, and the numbers that need a look. */
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { ChevronRight, Hourglass, Palmtree, Timer, UserX, type LucideIcon } from "lucide-react-native";
import { T } from "@/components/ui";
import { minutesText } from "@/lib/format";
import type { OverviewDay } from "@/lib/dashboard";
import { colors, gradients, radius, shadow } from "@/theme";
import { Ring } from "./charts";

/** The team list filtered to one kind of day, or to latecomers. */
export type TeamFilter = "ALL" | "NOT_IN" | "ABSENT" | "LEAVE" | "LATE";

export const TodayHero: React.FC<{ day: OverviewDay; onPress: () => void }> = ({ day, onPress }) => {
  // People expected today: those on leave are not.
  const expected = day.present + day.absent + day.notIn;
  const share = expected > 0 ? day.present / expected : 0;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Today's attendance" style={({ pressed }) => [styles.hero, shadow.glow, pressed && { transform: [{ scale: 0.98 }] }]}>
      <LinearGradient colors={gradients.featured} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: radius.panel }]} />
      <View style={{ flex: 1, gap: 4 }}>
        <T size={13} weight="medium" color="rgba(255,255,255,0.8)">
          Present today
        </T>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
          <T size={44} weight="bold" color="#fff">
            {day.present}
          </T>
          <T size={16} weight="medium" color="rgba(255,255,255,0.75)">
            of {expected}
          </T>
        </View>
        <T size={12} color="rgba(255,255,255,0.75)">
          {day.overtimeMinutes > 0 ? `${minutesText(day.overtimeMinutes)} overtime so far` : expected === 0 ? "Nobody is expected today" : "Tap to see who"}
        </T>
      </View>
      <Ring share={share}>
        <T size={24} weight="bold" color="#fff">
          {Math.round(share * 100)}%
        </T>
      </Ring>
    </Pressable>
  );
};

const TILES: { filter: TeamFilter; label: string; icon: LucideIcon; ink: string; tint: string; value: (d: OverviewDay) => number }[] = [
  { filter: "LATE", label: "Late", icon: Timer, ink: "#b45309", tint: "#fef3e2", value: (d) => d.late },
  { filter: "NOT_IN", label: "Not in yet", icon: Hourglass, ink: "#0369a1", tint: "#e5f4fd", value: (d) => d.notIn },
  { filter: "ABSENT", label: "Absent", icon: UserX, ink: "#b91c1c", tint: "#fdecec", value: (d) => d.absent },
  { filter: "LEAVE", label: "On leave", icon: Palmtree, ink: "#7e22ce", tint: "#f4eafd", value: (d) => d.leave },
];

export const StatusTiles: React.FC<{ day: OverviewDay; onPick: (filter: TeamFilter) => void }> = ({ day, onPick }) => (
  <View style={styles.grid}>
    {TILES.map(({ filter, label, icon: Icon, ink, tint, value }) => (
      <Pressable
        key={filter}
        onPress={() => onPick(filter)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value(day)}`}
        style={({ pressed }) => [styles.tile, { backgroundColor: tint }, pressed && { transform: [{ scale: 0.97 }] }]}
      >
        <View style={styles.tileTop}>
          <View style={[styles.tileIcon, { backgroundColor: `${ink}1f` }]}>
            <Icon size={18} color={ink} />
          </View>
          <ChevronRight size={16} color={`${ink}99`} />
        </View>
        <T size={28} weight="bold" color={ink}>
          {value(day)}
        </T>
        <T size={12} weight="medium" color={colors.ink2}>
          {label}
        </T>
      </Pressable>
    ))}
  </View>
);

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: 16, padding: 20, borderRadius: radius.panel },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: { flexGrow: 1, flexBasis: "45%", borderRadius: radius.tile, padding: 14, gap: 2 },
  tileTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  tileIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
});
