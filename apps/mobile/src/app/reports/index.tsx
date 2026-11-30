import React, { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { CalendarClock, CalendarDays, ChartColumn, Clock, Fingerprint, SearchX, ShieldOff, type LucideIcon } from "lucide-react-native";
import { MOST_USED_REPORTS, REPORT_DEFINITIONS, REPORT_GROUPS, type ReportDefinition, type ReportGroup } from "@biometric/shared";
import { Card, Chips, Empty, ListCard, Row, Screen, SearchField, T } from "@/components/ui";
import { useTeamAccess } from "@/lib/queries";
import { colors } from "@/theme";

const ICONS: Record<ReportGroup, LucideIcon> = { attendance: CalendarClock, registers: CalendarDays, summary: ChartColumn, hours: Clock, punches: Fingerprint };

export default function Reports() {
  const router = useRouter();
  const access = useTeamAccess();
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<ReportGroup | "most">("most");
  const term = search.trim().toLowerCase();

  const row = (d: ReportDefinition) => (
    <Row key={d.kind} icon={ICONS[d.group]} title={d.label} subtitle={d.description} onPress={() => router.push({ pathname: "/reports/[kind]", params: { kind: d.kind } })} />
  );

  // A search looks through every report; otherwise the chosen group is shown.
  const shown = term
    ? REPORT_DEFINITIONS.filter((d) => `${d.label} ${d.description}`.toLowerCase().includes(term))
    : group === "most"
      ? MOST_USED_REPORTS.map((kind) => REPORT_DEFINITIONS.find((d) => d.kind === kind)!)
      : REPORT_DEFINITIONS.filter((d) => d.group === group);

  if (!access.reports) {
    return (
      <Screen back title="Reports">
        <Card>
          <Empty icon={ShieldOff} title="You cannot read reports" />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen back title="Reports">
      <SearchField value={search} onChange={setSearch} placeholder="Search reports" />
      {!term && (
        <Chips<ReportGroup | "most">
          value={group}
          onChange={setGroup}
          options={[{ value: "most", label: "Most used" }, ...REPORT_GROUPS.map((g) => ({ value: g.key, label: g.label }))]}
        />
      )}
      {shown.length === 0 ? (
        <Card>
          <Empty icon={SearchX} title="No report matches" />
        </Card>
      ) : (
        <View style={{ gap: 8 }}>
          {!term && group !== "most" && (
            <T size={13} color={colors.ink2} style={{ paddingHorizontal: 4 }}>
              {REPORT_GROUPS.find((g) => g.key === group)?.description}
            </T>
          )}
          <ListCard>{shown.map(row)}</ListCard>
        </View>
      )}
    </Screen>
  );
}
