import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChartColumn, ClipboardCheck, Contact, Fingerprint, MapPinned, Users, type LucideIcon } from "lucide-react-native";
import { DAY_STATUS_LABEL, dayStatusLabel, type AttendancePage, type DayStatus } from "@biometric/shared";
import {
  Avatar, Badge, Card, Chips, Empty, Grid, ListCard, Loaded, Loading, MoreRows, Notice, Row, Screen, SearchField, StatTile, Switcher, T, loadMore,
} from "@/components/ui";
import { api, errorMessage, query } from "@/lib/api";
import { addDays, formatDate, formatTime, minutesText, today } from "@/lib/format";
import { createCan } from "@/lib/permissions";
import { usePaged, usePendingApprovals, useTeamAccess } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useDebounced } from "@/lib/useDebounced";
import { colors, radius, shadow } from "@/theme";

/** Everything about other people: approvals, reports, and who is in. */
export default function Team() {
  const router = useRouter();
  const access = useTeamAccess();
  const { user } = useSession();
  const canEmployees = createCan(user)("employees", "read");
  const client = useQueryClient();
  const { count } = usePendingApprovals();
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<DayStatus | "ALL" | "LATE">("ALL");
  // The dashboard opens this screen on one kind of day.
  const asked = useLocalSearchParams<{ filter?: DayStatus | "ALL" | "LATE"; at?: string }>();
  const [seen, setSeen] = useState<string | undefined>(undefined);
  if (asked.at !== seen) {
    setSeen(asked.at);
    setStatus(asked.filter ?? "ALL");
    setDate(today());
    setSearch("");
  }
  const term = useDebounced(search.trim());

  const board = usePaged<AttendancePage>(
    ["attendance", "team", date, term, status],
    (page) =>
      api(`/attendance${query({ from: date, to: date, search: term, status: status === "ALL" || status === "LATE" ? null : status, late: status === "LATE" ? "true" : null, sort: "name:asc", page, pageSize: 30 })}`),
    access.attendance
  );
  const first = board.data?.pages[0];
  const summary = first?.summary ?? {};
  const everyone = Object.values(summary).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <Screen
      tab
      title="Team"
      refreshing={board.isRefetching && !board.isFetchingNextPage}
      onRefresh={() => void client.invalidateQueries()}
      onEndReached={access.attendance ? loadMore(board) : undefined}
    >
      {(access.approvals || access.reports || access.punches || canEmployees) && (
        <Grid>
          {access.approvals && <Tile icon={ClipboardCheck} label="Approvals" hint={count ? `${count} waiting` : "Nothing waiting"} badge={count} onPress={() => router.push("/approvals")} />}
          {access.punches && <Tile icon={MapPinned} label="Punch map" hint="Where people punched" onPress={() => router.push("/punch-map")} />}
          {access.reports && <Tile icon={ChartColumn} label="Reports" hint="Late, absent, monthly" onPress={() => router.push("/reports")} />}
          {canEmployees && <Tile icon={Contact} label="Employees" hint="By department" onPress={() => router.push("/people")} />}
        </Grid>
      )}

      {access.punches && !access.attendance && <PunchesToday />}

      {access.attendance && (
        <>
          <Switcher
            label={date === today() ? "Today" : formatDate(date, true)}
            onPrevious={() => setDate(addDays(date, -1))}
            onNext={() => setDate(addDays(date, 1))}
            nextDisabled={date >= today()}
          />
          <SearchField value={search} onChange={setSearch} placeholder="Search name or code" />
          <Chips<DayStatus | "ALL" | "LATE">
            value={status}
            onChange={setStatus}
            options={[
              // While only latecomers are listed, the server counts only them: no other totals to show.
              { value: "ALL", label: "All", count: first && status !== "LATE" ? everyone : undefined },
              // Latecomers are counted across every kind of day.
              ...((first?.totals.lateDays ?? 0) > 0 || status === "LATE" ? [{ value: "LATE" as const, label: "Late", count: first?.totals.lateDays ?? 0 }] : []),
              ...(["PRESENT", "NOT_IN", "ABSENT", "INCOMPLETE", "HALF_DAY", "LEAVE", "HOLIDAY", "WEEKEND"] as DayStatus[])
                .filter((s) => status !== "LATE" && (summary[s] || s === status))
                .map((s) => ({ value: s, label: DAY_STATUS_LABEL[s], count: summary[s] ?? 0 })),
            ]}
          />
          {!board.items ? (
            board.error ? (
              <Notice message={errorMessage(board.error)} />
            ) : (
              <Loading />
            )
          ) : board.items.length === 0 ? (
            <Card>
              <Empty icon={Users} title="Nobody to show" description={term ? "No one matches this search." : "There is no attendance for this day."} />
            </Card>
          ) : (
            <ListCard>
              {board.items.map((r) => (
                <Row
                  key={r.id}
                  left={<Avatar name={r.employeeName} />}
                  title={r.employeeName}
                  subtitle={
                    [
                      r.firstInAt ? `${formatTime(r.firstInAt, r.timeZone)}${r.lastOutAt ? ` to ${formatTime(r.lastOutAt, r.timeZone)}` : ""}` : r.departmentName,
                      r.lateMinutes ? `late ${minutesText(r.lateMinutes)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  }
                  right={<Badge status={r.status} label={dayStatusLabel(r.status, r.shiftOver)} />}
                  onPress={() => router.push({ pathname: "/employee/[id]", params: { id: r.employeeId, name: r.employeeName, code: r.employeeCode } })}
                />
              ))}
            </ListCard>
          )}
          <MoreRows list={board} />
        </>
      )}
    </Screen>
  );
}

const Tile: React.FC<{ icon: LucideIcon; label: string; hint: string; badge?: number; onPress: () => void }> = ({ icon: Icon, label, hint, badge, onPress }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.tile, pressed && { transform: [{ scale: 0.97 }] }]}>
    <View style={styles.tileIcon}>
      <Icon size={22} color={colors.primary} />
    </View>
    <T weight="semibold">{label}</T>
    <T size={12} color={colors.ink2}>
      {hint}
    </T>
    {badge ? (
      <View style={styles.count}>
        <T size={12} weight="semibold" color="#fff">
          {badge}
        </T>
      </View>
    ) : null}
  </Pressable>
);

interface TodaySummary {
  punchCount: number;
  presentCount: number;
  recent: { id: number; punchedAt: string; employeeName: string | null; deviceName: string | null; timeZone: string | null }[];
}

/** For people who may read punches but not attendance. */
const PunchesToday: React.FC = () => {
  const summary = useQuery({ queryKey: ["punches", "today"], queryFn: () => api<TodaySummary>("/punches/today"), refetchInterval: 60_000 });
  return (
    <Loaded query={summary}>
      {(s) => (
        <>
          <Grid>
            <StatTile label="People who punched today" value={s.presentCount} icon={Users} />
            <StatTile label="Punches today" value={s.punchCount} icon={Fingerprint} />
          </Grid>
          {s.recent.length > 0 && (
            <ListCard>
              {s.recent.slice(0, 20).map((p) => (
                <Row
                  key={p.id}
                  left={<Avatar name={p.employeeName ?? "?"} />}
                  title={p.employeeName ?? "Unknown person"}
                  subtitle={p.deviceName ?? "App or manual"}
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
  tile: { flexGrow: 1, flexBasis: "45%", backgroundColor: colors.surface, borderRadius: radius.tile, padding: 16, gap: 4, ...shadow.card },
  tileIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  count: { position: "absolute", top: 12, right: 12, minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, backgroundColor: colors.bad, alignItems: "center", justifyContent: "center" },
});
