import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge, ListCard, Loaded, Row, Screen, Switcher, T } from "@/components/ui";
import { api, query } from "@/lib/api";
import { addDays, formatClock, formatDate, today, weekdayOf } from "@/lib/format";
import { colors } from "@/theme";

/** The parts of GET /shifts/mine this page shows (the web app's PreviewResult, one person). */
interface MyShifts {
  days: { date: string }[];
  shifts: { id: string; name: string; startTime: string; endTime: string; crossesMidnight: boolean }[];
  employees: {
    days: { dayType: "WORKING" | "WEEKEND" | "HOLIDAY"; holidayName: string | null; employed: boolean }[];
    cells: ({ shiftId: string } | null)[];
  }[];
}

export default function Shifts() {
  // Weeks start on Monday.
  const thisWeek = addDays(today(), -((weekdayOf(today()) + 6) % 7));
  const [from, setFrom] = useState(thisWeek);
  const to = addDays(from, 6);
  const shifts = useQuery({ queryKey: ["shifts", from], queryFn: () => api<MyShifts>(`/shifts/mine${query({ from, to })}`) });

  return (
    <Screen back title="My shifts" refreshing={shifts.isRefetching} onRefresh={() => void shifts.refetch()}>
      <Switcher label={`${formatDate(from)} to ${formatDate(to)}`} onPrevious={() => setFrom(addDays(from, -7))} onNext={() => setFrom(addDays(from, 7))} />
      <Loaded query={shifts}>
        {(data) => {
          const me = data.employees[0];
          if (!me) return <T color={colors.ink2}>No schedule for this week.</T>;
          return (
            <ListCard>
              {data.days.map(({ date }, i) => {
                const info = me.days[i];
                const shift = data.shifts.find((s) => s.id === me.cells[i]?.shiftId);
                const off = info?.dayType === "HOLIDAY" ? (info.holidayName ?? "Holiday") : info?.dayType === "WEEKEND" ? "Weekend" : null;
                return (
                  <Row
                    key={date}
                    title={`${formatDate(date)}${date === today() ? " (today)" : ""}`}
                    subtitle={
                      !info?.employed
                        ? "Outside your employment dates"
                        : shift
                          ? `${shift.name} · ${formatClock(shift.startTime)} to ${formatClock(shift.endTime)}${shift.crossesMidnight ? " (next day)" : ""}`
                          : "No shift"
                    }
                    right={off ? <Badge status={info!.dayType} label={off} /> : undefined}
                  />
                );
              })}
            </ListCard>
          );
        }}
      </Loaded>
    </Screen>
  );
}
