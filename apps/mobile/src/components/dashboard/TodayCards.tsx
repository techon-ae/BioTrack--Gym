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

const TILES: { filter: TeamFilter; label: string; icon: LucideIcon; ink: string; value: (d: OverviewDay) => number }[] = [
  { filter: "LATE", label: "Late", icon: Timer, ink: "#b45309", value: (d) => d.late },
  { filter: "NOT_IN", label: "Not in yet", icon: Hourglass, ink: "#0369a1", value: (d) => d.notIn },
  { filter: "ABSENT", label: "Absent", icon: UserX, ink: "#b91c1c", value: (d) => d.absent },
  { filter: "LEAVE", label: "On leave", icon: Palmtree, ink: "#7e22ce", value: (d) => d.leave },
];

export const StatusTiles: React.FC<{ day: OverviewDay; onPick: (filter: TeamFilter) => void }> = ({ day, onPick }) => (
  <View style={styles.grid}>
    {TILES.map(({ filter, label, icon: Icon, ink, value }) => (
      <Pressable
        key={filter}
        onPress={() => onPick(filter)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value(day)}`}
        // White with a coloured edge: pale fills disappeared into the page on a phone screen.
        style={({ pressed }) => [styles.tile, shadow.float, { borderColor: ink }, pressed && { transform: [{ scale: 0.97 }] }]}
      >
        <View style={styles.tileTop}>
          <View style={[styles.tileIcon, { backgroundColor: ink }]}>
            <Icon size={18} color="#fff" />
          </View>
          <ChevronRight size={18} color={ink} />
        </View>
        <T size={28} weight="bold" color={ink}>
          {value(day)}
        </T>
        <T size={13} weight="semibold">
          {label}
        </T>
      </Pressable>
    ))}
  </View>
);

const styles = StyleSheet.create({
  hero: { flexDirection: "row", alignItems: "center", gap: 16, padding: 20, borderRadius: radius.panel },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: { flexGrow: 1, flexBasis: "45%", borderRadius: radius.tile, padding: 14, gap: 2, backgroundColor: colors.surface, borderWidth: 1.5, borderLeftWidth: 6 },
  tileTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  tileIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
});
