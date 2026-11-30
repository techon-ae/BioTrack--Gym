import React, { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { FileSearch, SlidersHorizontal, UserSearch } from "lucide-react-native";
import {
  MAX_REPORT_RANGE_DAYS,
  daysBetween,
  needsEmployee,
  reportDates,
  reportDefinition,
  reportFilters,
  type ReportDatePreset,
  type ReportDefinition,
  type ReportResult,
  type ReportRow,
} from "@biometric/shared";
import { ReportCard } from "@/components/ReportCard";
import { DateField } from "@/components/DateField";
import {
  Avatar, Button, Card, Chips, Empty, Grid, IconButton, ListCard, Loading, MoreRows, Notice, PickerBox, Row, Screen, SearchField, Select, Sheet, StatTile, Switcher, T, loadMore,
} from "@/components/ui";
import { api, errorMessage, query } from "@/lib/api";
import { addMonths, formatDate, formatMonth, minutesText, monthEnd, monthStart, today } from "@/lib/format";
import { usePaged } from "@/lib/queries";
import { PRESET_LABEL, presetRange } from "@/lib/reports";
import { useDebounced } from "@/lib/useDebounced";
import { colors } from "@/theme";

interface Option {
  value: string;
  label: string;
  description?: string;
}
type PageOfRows = ReportResult & { items: ReportRow[] };

export default function ReportScreen() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const def = reportDefinition(kind);
  if (!def) {
    return (
      <Screen back title="Report">
        <Card>
          <Empty icon={FileSearch} title="This report does not exist" />
        </Card>
      </Screen>
    );
  }
  // A different report starts with its own dates and filters.
  return <Report key={def.kind} def={def} />;
}

const Report: React.FC<{ def: ReportDefinition }> = ({ def }) => {
  const presets = reportDates(def);
  const filters = reportFilters(def);
  const monthly = def.period === "month";

  const [preset, setPreset] = useState<ReportDatePreset | "custom">(presets[0] ?? "month");
  const [month, setMonth] = useState(() => monthStart(today()));
  const [custom, setCustom] = useState(() => ({ from: monthStart(today()), to: today() }));
  const [search, setSearch] = useState("");
  const [departmentId, setDepartment] = useState<string | null>(null);
  const [groupId, setGroup] = useState<string | null>(null);
  const [employee, setEmployee] = useState<Option | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const term = useDebounced(search.trim());

  const range = monthly ? { from: month, to: monthEnd(month) } : preset === "custom" ? custom : presetRange(preset);
  const rangeProblem =
    range.to < range.from
      ? "The last date is before the first."
      : daysBetween(range.from, range.to) + 1 > MAX_REPORT_RANGE_DAYS
        ? `Choose at most ${MAX_REPORT_RANGE_DAYS} days.`
        : null;
  const waitingForPerson = needsEmployee(def) && !employee;

  const params = { ...range, departmentId, groupId, employeeId: employee?.value, search: filters.includes("search") ? term : null };
  const report = usePaged<PageOfRows>(
    ["reports", def.kind, params],
    async (page) => {
      const result = await api<ReportResult>(`/reports/${def.kind}${query({ ...params, page, pageSize: 25 })}`);
      return { ...result, items: result.rows };
    },
    !rangeProblem && !waitingForPerson
  );
  const first = report.data?.pages[0];

  const sheetFilters = filters.filter((f) => f === "department" || f === "group");
  const active = [departmentId, groupId].filter(Boolean).length;

  return (
    <Screen
      back
      title={def.label}
      subtitle={`${formatDate(range.from)}${range.to !== range.from ? ` to ${formatDate(range.to, true)}` : ""}`}
      action={
        sheetFilters.length ? (
          <View>
            <IconButton icon={SlidersHorizontal} label="Filters" onPress={() => setFiltersOpen(true)} />
            {active > 0 && <View style={{ position: "absolute", top: 4, right: 4, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />}
          </View>
        ) : undefined
      }
      refreshing={report.isRefetching && !report.isFetchingNextPage}
      onRefresh={() => void report.refetch()}
      onEndReached={loadMore(report)}
    >
      {monthly ? (
        <Switcher label={formatMonth(month)} onPrevious={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} nextDisabled={month >= monthStart(today())} />
      ) : (
        <>
          <Chips<ReportDatePreset | "custom">
            value={preset}
            onChange={setPreset}
            options={[...presets, "custom" as const].map((value) => ({ value, label: PRESET_LABEL[value] }))}
          />
          {preset === "custom" && (
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}>
                <DateField short label="From" max={today()} value={custom.from} onChange={(from) => setCustom((c) => ({ from, to: c.to < from ? from : c.to }))} />
              </View>
              <View style={{ flex: 1 }}>
                <DateField short label="To" max={today()} value={custom.to} onChange={(to) => setCustom((c) => ({ ...c, to }))} />
              </View>
            </View>
          )}
        </>
      )}
      {filters.includes("search") && <SearchField value={search} onChange={setSearch} placeholder="Search name or code" />}
      {filters.includes("employee") && <EmployeePicker value={employee} onChange={setEmployee} />}
      <Notice message={rangeProblem} />

      {rangeProblem ? null : waitingForPerson ? (
        <Card>
          <Empty icon={UserSearch} title="Choose an employee" description="This report is about one person." />
        </Card>
      ) : !report.items ? (
        report.error ? (
          <Card>
            <Notice message={errorMessage(report.error)} />
            <Button label="Try again" variant="outline" onPress={() => void report.refetch()} />
          </Card>
        ) : (
          <Loading />
        )
      ) : report.items.length === 0 ? (
        <Card>
          <Empty icon={FileSearch} title="Nothing to report" description="No one matches these dates and filters." />
        </Card>
      ) : (
        <>
          {first?.summary && (
            <Grid>
              {first.summary.map((s) => (
                <StatTile key={s.key} label={s.label} value={s.type === "minutes" ? minutesText(s.value) : s.value} />
              ))}
            </Grid>
          )}
          <T size={12} weight="medium" color={colors.ink2} style={{ paddingHorizontal: 4 }}>
            {first?.total} {first?.total === 1 ? "result" : "results"}
          </T>
          {report.items.map((row, i) => (
            <ReportCard key={i} def={def} columns={first!.columns} row={row} />
          ))}
          <MoreRows list={report} />
        </>
      )}

      <Sheet visible={filtersOpen} title="Filters" onClose={() => setFiltersOpen(false)}>
        <OrgFilters show={sheetFilters} departmentId={departmentId} groupId={groupId} onDepartment={setDepartment} onGroup={setGroup} enabled={filtersOpen} />
        <Button label="Show results" onPress={() => setFiltersOpen(false)} />
        <Button
          label="Clear filters"
          variant="ghost"
          onPress={() => {
            setDepartment(null);
            setGroup(null);
          }}
        />
      </Sheet>
    </Screen>
  );
};

const EVERYONE = "all";

const OrgFilters: React.FC<{
  show: string[];
  departmentId: string | null;
  groupId: string | null;
  onDepartment: (id: string | null) => void;
  onGroup: (id: string | null) => void;
  enabled: boolean;
}> = ({ show, departmentId, groupId, onDepartment, onGroup, enabled }) => {
  const options = useQuery({ queryKey: ["reports", "options"], queryFn: () => api<{ departments: Option[]; groups: Option[] }>("/reports/options"), enabled });
  const pick = (id: string) => (id === EVERYONE ? null : id);
  return (
    <>
      <Notice message={options.error ? errorMessage(options.error) : null} />
      {show.includes("department") && (
        <Select
          label="Department"
          value={departmentId ?? EVERYONE}
          options={[{ value: EVERYONE, label: "All departments" }, ...(options.data?.departments ?? []).map((d) => ({ value: d.value, label: d.description ? `${d.label} (${d.description})` : d.label }))]}
          onChange={(id) => onDepartment(pick(id))}
        />
      )}
      {show.includes("group") && (
        <Select
          label="Employee group"
          value={groupId ?? EVERYONE}
          options={[{ value: EVERYONE, label: "All groups" }, ...(options.data?.groups ?? [])]}
          onChange={(id) => onGroup(pick(id))}
        />
      )}
    </>
  );
};

/** Search the people this account may report on, and pick one. */
const EmployeePicker: React.FC<{ value: Option | null; onChange: (employee: Option) => void }> = ({ value, onChange }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const term = useDebounced(search.trim());
  const people = useQuery({
    queryKey: ["reports", "employees", term],
    queryFn: () => api<Option[]>(`/reports/employee-options${query({ search: term })}`),
    enabled: open,
  });
  return (
    <>
      <PickerBox label="Employee" value={value?.label ?? null} placeholder="Choose an employee" onPress={() => setOpen(true)} />
      <Sheet visible={open} title="Choose an employee" onClose={() => setOpen(false)}>
        <SearchField value={search} onChange={setSearch} placeholder="Search name or code" />
        <Notice message={people.error ? errorMessage(people.error) : null} />
        {people.isPending && !people.error ? (
          <Loading />
        ) : people.data?.length === 0 ? (
          <T color={colors.ink2}>Nobody matches.</T>
        ) : (
          <ListCard>
            {(people.data ?? []).map((p) => (
              <Row
                key={p.value}
                left={<Avatar name={p.label} />}
                title={p.label}
                subtitle={p.description}
                onPress={() => {
                  onChange(p);
                  setOpen(false);
                }}
              />
            ))}
          </ListCard>
        )}
      </Sheet>
    </>
  );
};
