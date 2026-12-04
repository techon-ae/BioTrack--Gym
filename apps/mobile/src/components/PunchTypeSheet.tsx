/** "Select Punch Type": the six kinds of punch, and an optional note to go with it. */
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AlarmClock, AlarmClockOff, Clock3, LogIn, LogOut, Wrench, type LucideIcon } from "lucide-react-native";
import { APP_PUNCH_NAME, APP_PUNCH_STATES, PUNCH_REMARK_MAX, type AppPunchState } from "@biometric/shared";
import { buzz } from "@/lib/feedback";
import { formatTime } from "@/lib/format";
import { colors } from "@/theme";
import { Field, Sheet, T } from "./ui";

const LOOK: Record<AppPunchState, { icon: LucideIcon; ink: string; tint: string }> = {
  CHECK_IN: { icon: LogIn, ink: "#15803d", tint: "#e8f6ec" },
  CHECK_OUT: { icon: LogOut, ink: "#dc2626", tint: "#fdecec" },
  BREAK_OUT: { icon: AlarmClockOff, ink: "#d97706", tint: "#fef3e2" },
  BREAK_IN: { icon: AlarmClock, ink: "#0284c7", tint: "#e5f4fd" },
  OT_IN: { icon: Wrench, ink: "#9333ea", tint: "#f4eafd" },
  OT_OUT: { icon: Wrench, ink: "#4f46e5", tint: "#eceafd" },
};

interface Props {
  visible: boolean;
  /** The likely next punch, outlined more strongly. */
  suggested: AppPunchState;
  timeZone: string;
  /** A note must be written before a type can be chosen. */
  remarkRequired?: boolean;
  onClose: () => void;
  onChoose: (state: AppPunchState, remark: string) => void;
}

export const PunchTypeSheet: React.FC<Props> = ({ visible, suggested, timeZone, remarkRequired, onClose, onChoose }) => (
  <Sheet visible={visible} title="Select Punch Type" onClose={onClose}>
    {/* Mounted only while open, so the note starts empty each time. */}
    {visible && <Choices suggested={suggested} timeZone={timeZone} remarkRequired={remarkRequired} onChoose={onChoose} />}
  </Sheet>
);

const Choices: React.FC<Pick<Props, "suggested" | "timeZone" | "remarkRequired" | "onChoose">> = ({ suggested, timeZone, remarkRequired, onChoose }) => {
  const [remark, setRemark] = useState("");
  const [missing, setMissing] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <>
      {/* Above the types when it must be written first. */}
      {remarkRequired && (
        <Field label="Remark (required)" value={remark} onChangeText={setRemark} maxLength={PUNCH_REMARK_MAX} placeholder="For example: visiting a client" error={missing && !remark.trim() ? "Write a remark first." : null} />
      )}
      <View style={styles.grid}>
        {APP_PUNCH_STATES.map((state) => {
          const { icon: Icon, ink, tint } = LOOK[state];
          const likely = state === suggested;
          return (
            <Pressable
              key={state}
              onPress={() => {
                buzz();
                if (remarkRequired && !remark.trim()) return setMissing(true);
                onChoose(state, remark.trim());
              }}
              accessibilityRole="button"
              accessibilityLabel={APP_PUNCH_NAME[state]}
              accessibilityHint={likely ? "Suggested next punch" : undefined}
              style={({ pressed }) => [
                styles.tile,
                { backgroundColor: tint, borderColor: likely ? ink : `${ink}40`, borderWidth: likely ? 2.5 : 1 },
                pressed && { transform: [{ scale: 0.96 }] },
              ]}
            >
              <View style={[styles.icon, { backgroundColor: `${ink}1f` }]}>
                <Icon size={24} color={ink} />
              </View>
              <T size={13} weight="semibold" center>
                {APP_PUNCH_NAME[state]}
              </T>
            </Pressable>
          );
        })}
      </View>
      {!remarkRequired && <Field label="Remark (optional)" value={remark} onChangeText={setRemark} maxLength={PUNCH_REMARK_MAX} placeholder="For example: visiting a client" />}
      <View style={styles.time}>
        <Clock3 size={16} color={colors.primary} />
        <T size={13} weight="medium" color={colors.ink2}>
          Current time: {formatTime(now.toISOString(), timeZone)}
        </T>
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  tile: { width: "31.5%", alignItems: "center", gap: 8, paddingVertical: 14, borderRadius: 16 },
  icon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  time: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});
