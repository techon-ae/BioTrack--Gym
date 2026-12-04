/** One person's month: a calendar coloured by result, the day that was tapped, and totals. */
import React, { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { CalendarCheck, Clock, Timer, UserX } from "lucide-react-native";
import { DAY_STATUS_LABEL, dayStatusLabel, type DayStatus } from "@biometric/shared";
import { PUNCH_STATE_LABEL, formatDate, formatTime, minutesText, monthEnd, monthStart, today } from "@/lib/format";
import { useAttendance, useDay } from "@/lib/queries";
import { colors } from "@/theme";
import { Calendar, DAY_COLORS } from "./Calendar";
import { Badge, Button, Card, Figure, Grid, Loaded, StatTile, T } from "./ui";

/** employeeId null: the signed-in person's own month. */
export const AttendanceMonth: React.FC<{ employeeId: string | null }> = ({ employeeId }) => {
  const [month, setMonth] = useState(() => monthStart(today()));
  const [selected, setSelected] = useState(today);
  const to = month === monthStart(today()) ? today() : monthEnd(month);
  const attendance = useAttendance(employeeId, month, to);

  const marks: Record<string, DayStatus> = {};
  for (const d of attendance.data?.items ?? []) marks[d.workDate] = d.status;
  const shown = (Object.keys(DAY_COLORS) as DayStatus[]).filter((s) => Object.values(marks).includes(s));

  return (
    <>
      <Card>
        <Calendar
          month={month}
          max={today()}
          marks={marks}
          selected={selected}
          onSelect={setSelected}
          onMonth={(next) => {
            setMonth(next);
            setSelected(next === monthStart(today()) ? today() : monthEnd(next));
          }}
        />
        {shown.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
            {shown.map((s) => (
              <View key={s} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: DAY_COLORS[s].fg }} />
                <T size={12} color={colors.ink2}>
                  {DAY_STATUS_LABEL[s]}
                </T>
              </View>
            ))}
          </View>
        )}
      </Card>

      <SelectedDay employeeId={employeeId} date={selected} />

      <Loaded query={attendance}>
        {(a) => (
          <Grid>
            <StatTile label="Days present" value={(a.summary.PRESENT ?? 0) + (a.summary.HALF_DAY ?? 0)} icon={CalendarCheck} />
            <StatTile label="Late days" value={a.totals.lateDays} icon={Timer} />
            <StatTile label="Absent days" value={a.summary.ABSENT ?? 0} icon={UserX} />
            <StatTile label="Hours worked" value={minutesText(a.totals.workedMinutes)} icon={Clock} />
          </Grid>
        )}
      </Loaded>
    </>
  );
};

const SelectedDay: React.FC<{ employeeId: string | null; date: string }> = ({ employeeId, date }) => {
  const router = useRouter();
  const day = useDay(employeeId, date);
  return (
    <Loaded query={day}>
      {(d) => {
        const r = d.stored;
        return (
          <Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <T weight="semibold" style={{ flex: 1 }}>
                {formatDate(date, true)}
              </T>
              {r && <Badge status={r.status} label={dayStatusLabel(r.status, r.shiftOver)} />}
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Figure label="First in" value={formatTime(r?.firstInAt, d.timeZone)} />
              <Figure label="Last out" value={formatTime(r?.lastOutAt, d.timeZone)} />
              <Figure label="Worked" value={r?.workedMinutes ? minutesText(r.workedMinutes) : "-"} />
            </View>
            {d.punches.length === 0 ? (
              <T size={13} color={colors.ink2}>
                No punches for this day.
              </T>
            ) : (
              d.punches.map((p) => (
                <View key={p.id} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <T size={13} color={p.used ? colors.ink : colors.ink3}>
                    {PUNCH_STATE_LABEL[p.state]}
                    {p.used ? "" : " (not counted)"}
                  </T>
                  <T size={13} weight="semibold" color={p.used ? colors.ink : colors.ink3}>
                    {formatTime(p.at, d.timeZone)}
                  </T>
                </View>
              ))
            )}
            <Button
              size="sm"
              variant="outline"
              label="Day details"
              onPress={() => router.push({ pathname: "/day/[date]", params: employeeId ? { date, employeeId } : { date } })}
            />
          </Card>
        );
      }}
    </Loaded>
  );
};
