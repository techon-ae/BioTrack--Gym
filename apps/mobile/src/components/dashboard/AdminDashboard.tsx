/** The home screen of someone who looks after others: today at a glance, and one tap to act. */
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { ChartColumn, ChevronRight, ClipboardCheck, Cpu, Fingerprint, MapPinned, Users, type LucideIcon } from "lucide-react-native";
import { Avatar, Button, Card, Empty, ListCard, Loaded, Row, T } from "@/components/ui";
import { useDeviceHealth, useTodayPunches, useWeek } from "@/lib/dashboard";
import { formatDate, formatTime, today } from "@/lib/format";
import { usePendingApprovals, useTeamAccess } from "@/lib/queries";
import { colors, radius, shadow } from "@/theme";
import { ShareBar, WeekColumns } from "./charts";
import { StatusTiles, TodayHero, type TeamFilter } from "./TodayCards";

const weekday = (date: string) => formatDate(date).slice(0, 3);

export const AdminDashboard: React.FC = () => {
  const router = useRouter();
  const access = useTeamAccess();
  const { count } = usePendingApprovals();
  const week = useWeek();
  // `at` makes the same filter count as a new request each time it is tapped.
  const openTeam = (filter: TeamFilter) => router.push({ pathname: "/team", params: { filter, at: String(Date.now()) } });

  const actions: { label: string; icon: LucideIcon; ink: string; badge?: number; show: boolean; open: () => void }[] = [
    { label: "Approvals", icon: ClipboardCheck, ink: "#d97706", badge: count, show: access.approvals, open: () => router.push("/approvals") },
    { label: "Punch map", icon: MapPinned, ink: "#15803d", show: access.punches, open: () => router.push("/punch-map") },
    { label: "Reports", icon: ChartColumn, ink: "#7e22ce", show: access.reports, open: () => router.push("/reports") },
    { label: "Team", icon: Users, ink: colors.primary, show: access.attendance, open: () => openTeam("ALL") },
  ];

  return (
    <>
      {access.attendance && (
        <Loaded query={week}>
          {(data) => (
            <>
              <TodayHero day={data.days[6]} onPress={() => openTeam("ALL")} />
              <StatusTiles day={data.days[6]} onPick={openTeam} />
            </>
          )}
        </Loaded>
      )}

      {access.approvals && count > 0 && (
        <Pressable onPress={() => router.push("/approvals")} accessibilityRole="button" accessibilityLabel={`${count} requests waiting`} style={({ pressed }) => [styles.waiting, pressed && { transform: [{ scale: 0.98 }] }]}>
          <View style={styles.waitingCount}>
            <T size={18} weight="bold" color="#fff">
              {count}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T weight="semibold">{count === 1 ? "Request waiting" : "Requests waiting"}</T>
            <T size={12} color={colors.ink2}>
              Approve or reject them now
            </T>
          </View>
          <ChevronRight size={20} color={colors.warn} />
        </Pressable>
      )}

      <View style={styles.actions}>
        {actions
          .filter((a) => a.show)
          .map(({ label, icon: Icon, ink, badge, open }) => (
            <Pressable key={label} onPress={open} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.action, pressed && { transform: [{ scale: 0.95 }] }]}>
              <View style={[styles.actionIcon, { backgroundColor: `${ink}1a` }]}>
                <Icon size={22} color={ink} />
              </View>
              <T size={11} weight="medium" center numberOfLines={1}>
                {label}
              </T>
              {badge ? <View style={styles.dot} /> : null}
            </Pressable>
          ))}
      </View>

      {week.data && (
        <Card>
          <T weight="semibold">Last 7 days</T>
          <WeekColumns days={week.data.days.map((d) => ({ key: d.date, label: weekday(d.date), present: d.present, absent: d.absent, current: d.date === today() }))} />
        </Card>
      )}

      {week.data && week.data.departments.length > 0 && (
        <Card>
          <T weight="semibold">Departments today</T>
          {week.data.departments.slice(0, 6).map((d) => (
            <ShareBar key={d.name} label={d.name} part={d.present} whole={d.total} />
          ))}
        </Card>
      )}

      <DeviceCard />
      <LatestPunches />
    </>
  );
};

const DeviceCard: React.FC = () => {
  const { allowed, loaded, total, offline } = useDeviceHealth();
  if (!allowed || !loaded || total === 0) return null;
  const fine = offline.length === 0;
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={[styles.actionIcon, { backgroundColor: fine ? colors.okSoft : colors.badSoft }]}>
          <Cpu size={22} color={fine ? colors.ok : colors.bad} />
        </View>
        <View style={{ flex: 1 }}>
          <T weight="semibold">
            {total - offline.length} of {total} devices online
          </T>
          <T size={12} color={colors.ink2}>
            {fine ? "All terminals are connected" : "Check the ones below"}
          </T>
        </View>
      </View>
      {offline.slice(0, 4).map((d) => (
        <View key={d.id} style={styles.device}>
          <View style={[styles.state, { backgroundColor: colors.bad }]} />
          <T size={13} weight="medium" numberOfLines={1} style={{ flex: 1 }}>
            {d.name}
          </T>
          <T size={12} color={colors.ink2}>
            {d.lastSeenAt ? `Last seen ${formatTime(d.lastSeenAt)}` : "Never connected"}
          </T>
        </View>
      ))}
      {offline.length > 4 && (
        <T size={12} color={colors.ink2}>
          and {offline.length - 4} more
        </T>
      )}
    </Card>
  );
};

const LatestPunches: React.FC = () => {
  const router = useRouter();
  const access = useTeamAccess();
  const punches = useTodayPunches();
  if (!access.punches) return null;
  return (
    <Loaded query={punches}>
      {(data) => (
        <>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Fingerprint size={18} color={colors.primary} />
              <T weight="semibold">
                {data.punchCount} {data.punchCount === 1 ? "punch" : "punches"} today
              </T>
            </View>
            <Button size="sm" variant="ghost" label="Map" onPress={() => router.push("/punch-map")} />
          </View>
          {data.recent.length === 0 ? (
            <Card>
              <Empty icon={Fingerprint} title="No punches yet today" />
            </Card>
          ) : (
            <ListCard>
              {data.recent.slice(0, 5).map((p) => (
                <Row
                  key={p.id}
                  left={<Avatar name={p.employeeName ?? "?"} />}
                  title={p.employeeName ?? "Unknown person"}
                  subtitle={[p.deviceName ?? "App or manual", p.branchName].filter(Boolean).join(" · ")}
                  right={<T weight="semibold">{formatTime(p.punchedAt, p.timeZone ?? undefined)}</T>}
                />
              ))}
            </ListCard>
          )}
        </>
      )}
    </Loaded>
  );
};

const styles = StyleSheet.create({
  waiting: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.tile, backgroundColor: colors.warnSoft, borderWidth: 1, borderColor: "#fcd34d" },
  waitingCount: { minWidth: 44, height: 44, borderRadius: 22, paddingHorizontal: 8, backgroundColor: "#d97706", alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", gap: 8 },
  action: { flex: 1, alignItems: "center", gap: 6, backgroundColor: colors.surface, borderRadius: radius.tile, borderWidth: 1, borderColor: "#cbd5e1", paddingVertical: 12, paddingHorizontal: 2, ...shadow.card },
  actionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", top: 10, right: 14, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.bad, borderWidth: 2, borderColor: colors.surface },
  device: { flexDirection: "row", alignItems: "center", gap: 10 },
  state: { width: 8, height: 8, borderRadius: 4 },
});
