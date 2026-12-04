import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CalendarDays, Clock, Palmtree, Plane, Timer, TimerReset, UserX, type LucideIcon } from "lucide-react-native";
import { dayStatusLabel, Role } from "@biometric/shared";
import { AdminDashboard } from "@/components/dashboard/AdminDashboard";
import { PunchList } from "@/components/lists";
import { BrandMark } from "@/components/Logo";
import { PunchCard } from "@/components/PunchCard";
import { Badge, Button, Card, Empty, Figure, Grid, Loaded, Screen, Segmented, StatTile, T } from "@/components/ui";
import { formatClock, formatDate, formatTime, minutesText, monthStart, today } from "@/lib/format";
import { useAttendance, useDay, usePunches, useTeamAccess } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { colors, radius, shadow } from "@/theme";

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

export default function Home() {
  const { user } = useSession();
  const team = useTeamAccess();
  const client = useQueryClient();
  const refreshing = useIsFetching() > 0;
  const date = today();
  const self = Boolean(user?.employeeId);
  // Someone who looks after others and is also an employee can switch between the two.
  const both = self && team.any;
  const [view, setView] = useState<"team" | "mine">(user?.role === Role.COMPANY_ADMIN ? "team" : "mine");
  const dashboard = team.any && (!self || view === "team");
  const day = useDay(null, date, self);
  const name = day.data?.employee.name ?? user?.name ?? user?.email?.split("@")[0] ?? "there";

  return (
    <Screen
      tab
      title={name}
      subtitle={`${greeting()} · ${formatDate(date)}`}
      action={<BrandMark size={44} />}
      refreshing={(self || team.any) && refreshing}
      onRefresh={() => void client.invalidateQueries()}
    >
      {both && (
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "team", label: "Dashboard" },
            { value: "mine", label: "My day" },
          ]}
        />
      )}
      {dashboard ? (
        <AdminDashboard />
      ) : self ? (
        <MyHome date={date} />
      ) : (
        <Card>
          <Empty icon={UserX} title="Your login is not linked to an employee record" description="Ask HR to link your account, then your shifts, punches and attendance appear here." />
        </Card>
      )}
    </Screen>
  );
}

/** The employee's own day: punch, shortcuts, today, the month and the latest punches. */
const MyHome: React.FC<{ date: string }> = ({ date }) => {
  const router = useRouter();
  const day = useDay(null, date);
  const month = useAttendance(null, monthStart(date), date);
  const punches = usePunches(null, 5);

  return (
    <>
      <PunchCard />

      <View style={{ flexDirection: "row", gap: 8 }}>
        <Action icon={Plane} label="Leave" onPress={() => router.push({ pathname: "/request/new", params: { type: "LEAVE" } })} />
        <Action icon={TimerReset} label="Missed punch" onPress={() => router.push({ pathname: "/request/new", params: { type: "MANUAL_LOG", date } })} />
        <Action icon={CalendarDays} label="Shifts" onPress={() => router.push("/shifts")} />
        <Action icon={Palmtree} label="Balance" onPress={() => router.push("/leave")} />
      </View>

      <Loaded query={day}>
        {(d) => {
          const saved = d.stored;
          return (
            <Card>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <T weight="semibold">Today</T>
                {saved && <Badge status={saved.status} label={`${dayStatusLabel(saved.status, saved.shiftOver)}${saved.provisional && saved.status !== "NOT_IN" ? " (so far)" : ""}`} />}
              </View>
              <T size={13} color={colors.ink2}>
                {d.shift
                  ? `${d.shift.name}, ${formatClock(d.shift.startTime)} to ${formatClock(d.shift.endTime)}${d.shift.crossesMidnight ? " (ends next day)" : ""}`
                  : "No shift today"}
              </T>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Figure label="First in" value={formatTime(saved?.firstInAt, d.timeZone)} />
                <Figure label="Last out" value={formatTime(saved?.lastOutAt, d.timeZone)} />
                <Figure label="Worked" value={saved?.workedMinutes ? minutesText(saved.workedMinutes) : "-"} />
              </View>
            </Card>
          );
        }}
      </Loaded>

      <Loaded query={month}>
        {(m) => (
          <Grid>
            <StatTile featured label="Days present this month" value={(m.summary.PRESENT ?? 0) + (m.summary.HALF_DAY ?? 0)} hint={m.summary.HALF_DAY ? `${m.summary.HALF_DAY} half day` : undefined} icon={CalendarCheck} />
            <StatTile label="Late days" value={m.totals.lateDays} icon={Timer} />
            <StatTile label="Absent days" value={m.summary.ABSENT ?? 0} hint={m.summary.LEAVE ? `${m.summary.LEAVE} on leave` : undefined} icon={UserX} />
            <StatTile label="Hours worked" value={minutesText(m.totals.workedMinutes)} icon={Clock} />
          </Grid>
        )}
      </Loaded>

      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <T weight="semibold">My latest punches</T>
        <Button size="sm" variant="ghost" label="See all" onPress={() => router.push("/punches")} />
      </View>
      {punches.items && <PunchList punches={punches.items.slice(0, 5)} timeZone={day.data?.timeZone} />}
    </>
  );
};

/** A shortcut in thumb reach. */
const Action: React.FC<{ icon: LucideIcon; label: string; onPress: () => void }> = ({ icon: Icon, label, onPress }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.action, pressed && { transform: [{ scale: 0.95 }] }]}>
    <View style={styles.actionIcon}>
      <Icon size={20} color={colors.primary} />
    </View>
    <T size={11} weight="medium" center numberOfLines={1}>
      {label}
    </T>
  </Pressable>
);

const styles = StyleSheet.create({
  action: { flex: 1, alignItems: "center", gap: 6, backgroundColor: colors.surface, borderRadius: radius.tile, paddingVertical: 12, paddingHorizontal: 2, ...shadow.card },
  actionIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
});
