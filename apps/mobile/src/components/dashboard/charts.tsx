/** The dashboard's drawings: a ring, a week of columns and a share bar. */
import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { T } from "@/components/ui";
import { colors } from "@/theme";

/** How much of a circle is filled. `share` runs from 0 to 1. */
export const Ring: React.FC<{ share: number; size?: number; children?: React.ReactNode }> = ({ share, size = 116, children }) => {
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const round = 2 * Math.PI * radius;
  const filled = Math.max(0, Math.min(1, share)) * round;
  const middle = size / 2;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={middle} cy={middle} r={radius} stroke="rgba(255,255,255,0.22)" strokeWidth={stroke} fill="none" />
        {filled > 0 && (
          <Circle
            cx={middle}
            cy={middle}
            r={radius}
            stroke="#fff"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${filled} ${round}`}
            // Starts at the top rather than at the right.
            transform={`rotate(-90 ${middle} ${middle})`}
            fill="none"
          />
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>{children}</View>
    </View>
  );
};

export interface DayColumn {
  key: string;
  label: string;
  present: number;
  absent: number;
  /** The day being lived: written stronger. */
  current: boolean;
}

const CHART_HEIGHT = 104;

/** One column per day: present in green, absent stacked above it in red. */
export const WeekColumns: React.FC<{ days: DayColumn[] }> = ({ days }) => {
  const most = Math.max(1, ...days.map((d) => d.present + d.absent));
  const height = (n: number) => (n === 0 ? 0 : Math.max(4, Math.round((n / most) * CHART_HEIGHT)));
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.columns}>
        {days.map((d) => (
          <View key={d.key} style={styles.column} accessible accessibilityLabel={`${d.label}: ${d.present} present, ${d.absent} absent`}>
            <T size={11} weight={d.current ? "bold" : "medium"} color={d.current ? colors.ink : colors.ink2}>
              {d.present}
            </T>
            <View style={styles.stack}>
              {d.present + d.absent === 0 ? (
                <View style={styles.none} />
              ) : (
                <>
                  {d.absent > 0 && <View style={{ height: height(d.absent), backgroundColor: "#fca5a5" }} />}
                  {d.present > 0 && <View style={{ height: height(d.present), backgroundColor: d.current ? colors.primary : "#34d399" }} />}
                </>
              )}
            </View>
            <T size={11} weight={d.current ? "bold" : "regular"} color={d.current ? colors.primary : colors.ink3}>
              {d.label}
            </T>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 16, justifyContent: "center" }}>
        <Key color="#34d399" label="Present" />
        <Key color="#fca5a5" label="Absent" />
        <Key color={colors.primary} label="Today" />
      </View>
    </View>
  );
};

const Key: React.FC<{ color: string; label: string }> = ({ color, label }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
    <T size={11} color={colors.ink2}>
      {label}
    </T>
  </View>
);

/** A name, "7 of 9" and a bar showing that share. */
export const ShareBar: React.FC<{ label: string; part: number; whole: number }> = ({ label, part, whole }) => {
  const share = whole > 0 ? part / whole : 0;
  const tone = share >= 0.8 ? colors.ok : share >= 0.5 ? "#f59e0b" : colors.bad;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <T size={13} weight="medium" numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </T>
        <T size={12} color={colors.ink2}>
          {part} of {whole}
        </T>
      </View>
      <View style={styles.track}>
        <View style={{ width: `${Math.round(share * 100)}%`, height: 8, borderRadius: 4, backgroundColor: tone }} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  columns: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 6 },
  column: { flex: 1, alignItems: "center", gap: 6 },
  stack: { height: CHART_HEIGHT, width: "70%", maxWidth: 28, justifyContent: "flex-end", borderRadius: 8, overflow: "hidden" },
  none: { height: 4, borderRadius: 2, backgroundColor: colors.line },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.panel, overflow: "hidden" },
});
