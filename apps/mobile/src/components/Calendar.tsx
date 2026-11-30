import React, { useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, View } from "react-native";
import type { DayStatus } from "@biometric/shared";
import { addDays, addMonths, formatDate, monthEnd, formatMonth, today, weekdayOf, WEEKDAYS } from "@/lib/format";
import { buzz } from "@/lib/feedback";
import { colors } from "@/theme";
import { Switcher, T } from "./ui";

/** One colour per day result, used by the calendar and the monthly reports. */
export const DAY_COLORS: Record<DayStatus, { bg: string; fg: string }> = {
  PRESENT: { bg: "#d1fae5", fg: "#047857" },
  HALF_DAY: { bg: "#fef3c7", fg: "#b45309" },
  INCOMPLETE: { bg: "#ffedd5", fg: "#c2410c" },
  ABSENT: { bg: "#fee2e2", fg: "#b91c1c" },
  LEAVE: { bg: "#e0f2fe", fg: "#0369a1" },
  HOLIDAY: { bg: "#ede9fe", fg: "#6d28d9" },
  WEEKEND: { bg: "#eef1f6", fg: "#64748b" },
  NOT_IN: { bg: "#eef1f6", fg: "#475569" },
};

interface CalendarProps {
  /** The first day of the month shown. */
  month: string;
  onMonth: (month: string) => void;
  selected: string | null;
  onSelect: (date: string) => void;
  /** Colours days by their result. */
  marks?: Record<string, DayStatus>;
  /** The latest day that can be chosen. */
  max?: string;
}

/** A month you can swipe through. */
export const Calendar: React.FC<CalendarProps> = ({ month, onMonth, selected, onSelect, marks, max }) => {
  const days = Number(monthEnd(month).slice(8));
  // Blank boxes before the 1st, so each date sits under its weekday.
  const cells: (string | null)[] = [...Array<null>(weekdayOf(month)).fill(null), ...Array.from({ length: days }, (_, i) => addDays(month, i))];
  while (cells.length % 7) cells.push(null);
  const nextAllowed = !max || addMonths(month, 1) <= max;

  const latest = useRef({ month, onMonth, nextAllowed });
  latest.current = { month, onMonth, nextAllowed };
  const [swipe] = useState(() =>
    PanResponder.create({
      // Only a clearly sideways movement: taps and page scrolling pass through.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderRelease: (_, g) => {
        const now = latest.current;
        if (g.dx > 48) now.onMonth(addMonths(now.month, -1));
        else if (g.dx < -48 && now.nextAllowed) now.onMonth(addMonths(now.month, 1));
      },
    })
  );

  return (
    <View {...swipe.panHandlers} style={{ gap: 10 }}>
      <Switcher label={formatMonth(month)} onPrevious={() => onMonth(addMonths(month, -1))} onNext={() => onMonth(addMonths(month, 1))} nextDisabled={!nextAllowed} />
      <View style={styles.week}>
        {WEEKDAYS.map((d) => (
          <T key={d} size={11} weight="medium" color={colors.ink3} center style={styles.cell}>
            {d}
          </T>
        ))}
      </View>
      <View style={styles.week}>
        {cells.map((date, i) => {
          if (!date) return <View key={i} style={styles.cell} />;
          const off = Boolean(max && date > max);
          const mark = marks?.[date] ? DAY_COLORS[marks[date]] : null;
          const on = date === selected;
          return (
            <Pressable
              key={date}
              disabled={off}
              accessibilityRole="button"
              accessibilityLabel={formatDate(date, true)}
              accessibilityState={{ selected: on, disabled: off }}
              style={styles.cell}
              onPress={() => {
                buzz();
                onSelect(date);
              }}
            >
              <View style={[styles.day, mark && { backgroundColor: mark.bg }, date === today() && { borderColor: colors.primaryBorder }, on && styles.selected]}>
                <T weight={on || mark ? "semibold" : "regular"} color={on ? "#fff" : off ? colors.ink3 : (mark?.fg ?? colors.ink)}>
                  {Number(date.slice(8))}
                </T>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  week: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: `${100 / 7}%`, alignItems: "center", paddingVertical: 2 },
  day: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "transparent" },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
});
