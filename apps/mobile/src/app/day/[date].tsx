import React from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Fingerprint, Plus } from "lucide-react-native";
import { dayStatusLabel, isRealDate } from "@biometric/shared";
import { Badge, Button, Card, Grid, ListCard, Loaded, Row, Screen, StatTile, T } from "@/components/ui";
import { PUNCH_STATE_LABEL, formatDate, formatTime, minutesText, today } from "@/lib/format";
import { useDay } from "@/lib/queries";
import { colors } from "@/theme";

const IGNORED = { DUPLICATE: "Repeat, not counted", NOT_APPROVED: "Manual log not approved", OTHER_DAY: "Belongs to another day", OUTSIDE_WINDOW: "Outside the shift hours" } as const;

/** How one day was worked out: its result, its punches and each step. */
export default function Day() {
  const params = useLocalSearchParams<{ date: string; employeeId?: string }>();
  const date = params.date && isRealDate(params.date) ? params.date : today();
  const employeeId = params.employeeId || null;
  const router = useRouter();
  const day = useDay(employeeId, date);

  return (
    <Screen back title={formatDate(date, true)} subtitle={employeeId ? day.data?.employee.name : undefined} refreshing={day.isRefetching} onRefresh={() => void day.refetch()}>
      <Loaded query={day}>
        {(d) => {
          const r = d.stored;
          return (
            <>
              <Card>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <T weight="semibold" style={{ flex: 1 }}>
                    {d.shift ? d.shift.name : "No shift"}
                  </T>
                  {r && <Badge status={r.status} label={dayStatusLabel(r.status, r.shiftOver)} />}
                </View>
                {!r && <T color={colors.ink2}>There is no saved result for this day.</T>}
              </Card>
              {r && (
                <Grid>
                  <StatTile label="First in" value={formatTime(r.firstInAt, d.timeZone)} />
                  <StatTile label="Last out" value={formatTime(r.lastOutAt, d.timeZone)} />
                  <StatTile label="Worked" value={minutesText(r.workedMinutes)} />
                  <StatTile label="Break" value={minutesText(r.breakMinutes)} />
                  <StatTile label="Late" value={minutesText(r.lateMinutes)} />
                  <StatTile label="Overtime" value={minutesText(r.overtimeMinutes)} />
                </Grid>
              )}
              <T weight="semibold">Punches</T>
              {d.punches.length === 0 ? (
                <Card>
                  <T color={colors.ink2}>No punches for this day.</T>
                </Card>
              ) : (
                <ListCard>
                  {d.punches.map((p) => (
                    <Row
                      key={p.id}
                      icon={Fingerprint}
                      title={PUNCH_STATE_LABEL[p.state]}
                      subtitle={p.used ? undefined : p.reason ? IGNORED[p.reason] : "Not counted"}
                      struck={!p.used}
                      right={<T weight="semibold">{formatTime(p.at, d.timeZone)}</T>}
                    />
                  ))}
                </ListCard>
              )}
              {d.trace.some((s) => !s.quiet) && (
                <Card>
                  <T weight="semibold">How this was worked out</T>
                  {d.trace
                    .filter((s) => !s.quiet)
                    .map((s, i) => (
                      <T key={i} size={13} color={colors.ink2}>
                        • {s.text}
                      </T>
                    ))}
                </Card>
              )}
              {!employeeId && (
                <Button label="Report a missed punch" icon={Plus} variant="outline" onPress={() => router.push({ pathname: "/request/new", params: { type: "MANUAL_LOG", date } })} />
              )}
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}
