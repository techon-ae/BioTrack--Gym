import React, { useMemo, useState } from "react";
import { CreditCard, Cpu, Fingerprint, Plus, ScanFace, UserX } from "lucide-react";
import { AvatarChip, Badge, Button, DataTable, DatePicker, FilterBar, FilterSelect, SearchField, type ColumnDef, type ServerPagination, formatInstantDateTime } from "@biometric/ui";
import { tr } from "@/i18n";
import type { PunchItem } from "../services/punches.service";
import { ManualEntranceDialog } from "./ManualEntranceDialog";

export interface PersonLogFilters {
  search: string;
  deviceId: string;
  verifyMode: string;
  source: string;
  day: string;
}

interface PersonLogViewProps {
  punches: PunchItem[];
  total: number;
  isLoading?: boolean;
  pagination: ServerPagination;
  filters: PersonLogFilters;
  onFiltersChange: (next: PersonLogFilters) => void;
  devices: { id: string; name: string }[];
  /** May add a check-in by hand. */
  canAdd: boolean;
}

const VERIFY_ICON = { FACE: ScanFace, FINGERPRINT: Fingerprint } as const;

const EVENT_LABEL: Record<string, string> = {
  CHECK_IN: "Check in",
  CHECK_OUT: "Check out",
  BREAK_OUT: "Break out",
  BREAK_IN: "Break in",
  OT_IN: "Overtime in",
  OT_OUT: "Overtime out",
  UNKNOWN: "Entry",
};

/** Staff view of the punches: every check-in with who, where and how, with filters and manual entrance. */
export const PersonLogView: React.FC<PersonLogViewProps> = ({ punches, total, isLoading, pagination, filters, onFiltersChange, devices, canAdd }) => {
  const [adding, setAdding] = useState(false);
  const set = (patch: Partial<PersonLogFilters>) => onFiltersChange({ ...filters, ...patch });

  const columns = useMemo<ColumnDef<PunchItem>[]>(
    () => [
      {
        id: "badge",
        header: tr("Badge"),
        cell: ({ row }) => <span className="font-mono text-[12px] text-ink-2">{row.original.memberCode ?? row.original.pin ?? "-"}</span>,
      },
      {
        id: "member",
        header: tr("Name"),
        cell: ({ row }) =>
          row.original.memberName ? (
            <AvatarChip name={row.original.memberName} />
          ) : (
            <span className="inline-flex items-center gap-1 text-[13px] font-medium text-warn" title={tr("No member has this User ID yet. The punch is kept and links when the ID is registered.")}>
              <UserX className="h-3.5 w-3.5" />
              {tr("Unmatched")} {row.original.pin && <span className="font-mono text-[11px] text-ink-3">{tr("ID {pin}", { pin: row.original.pin })}</span>}
            </span>
          ),
      },
      { id: "mobile", header: tr("Mobile"), cell: ({ row }) => <span className="text-[13px] text-ink-2">{row.original.mobile ?? "-"}</span> },
      {
        id: "time",
        header: tr("Date and time"),
        cell: ({ row }) => <span className="whitespace-nowrap text-[13px] font-semibold text-ink tabular-nums">{formatInstantDateTime(row.original.punchedAt, { seconds: true, timeZone: row.original.timeZone ?? undefined })}</span>,
      },
      {
        id: "device",
        header: tr("Device"),
        cell: ({ row }) =>
          row.original.source === "MANUAL" ? (
            <Badge variant="info">{tr("Manual")}</Badge>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-2">
              <Cpu className="h-3.5 w-3.5 text-ink-3" />
              {row.original.deviceName ?? "-"}
            </span>
          ),
      },
      { id: "door", header: tr("Door"), cell: ({ row }) => <span className="text-[13px] text-ink-2">{row.original.doorName ?? "-"}</span> },
      {
        id: "verify",
        header: tr("Verify type"),
        cell: ({ row }) => {
          const mode = row.original.verifyMode;
          if (!mode) return <span className="text-ink-3">-</span>;
          const Icon = VERIFY_ICON[mode as keyof typeof VERIFY_ICON] ?? CreditCard;
          return (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-2">
              <Icon className="h-3.5 w-3.5 text-ink-3" />
              <span className="capitalize">{mode.toLowerCase()}</span>
            </span>
          );
        },
      },
      { id: "event", header: tr("Event"), cell: ({ row }) => <Badge variant="neutral">{tr(EVENT_LABEL[row.original.state] ?? row.original.state)}</Badge> },
      { id: "card", header: tr("Card no."), cell: ({ row }) => <span className="font-mono text-[12px] text-ink-2">{row.original.cardNo ?? "-"}</span> },
      { id: "branch", header: tr("Branch"), cell: ({ row }) => <span className="text-[13px] text-ink">{row.original.branchName ?? "-"}</span> },
    ],
    []
  );

  const anyFilter = Boolean(filters.search || filters.deviceId || filters.verifyMode || filters.source || filters.day);

  return (
    <div className="space-y-5">
      <FilterBar
        right={
          <>
            <SearchField value={filters.search} onValueChange={(v) => set({ search: v })} placeholder={tr("Search name, code, mobile or ID")} aria-label={tr("Search")} className="shrink-0 [&>input]:w-64" />
            {canAdd && (
              <Button size="md" onClick={() => setAdding(true)}>
                <Plus className="me-1 h-4 w-4" />
                {tr("Manual entrance")}
              </Button>
            )}
          </>
        }
      >
        <div className="w-40">
          <DatePicker value={filters.day} onChange={(day) => set({ day })} placeholder={tr("Any day")} className="h-9 text-[13px]" />
        </div>
        <FilterSelect label={tr("Device")} value={filters.deviceId} onChange={(e) => set({ deviceId: e.target.value })}>
          <option value="">{tr("All devices")}</option>
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label={tr("Verify type")} value={filters.verifyMode} onChange={(e) => set({ verifyMode: e.target.value })}>
          <option value="">{tr("Any verify type")}</option>
          <option value="FACE">{tr("Face")}</option>
          <option value="FINGERPRINT">{tr("Fingerprint")}</option>
          <option value="CARD">{tr("Card")}</option>
          <option value="PASSWORD">{tr("Password")}</option>
        </FilterSelect>
        <FilterSelect label={tr("Source")} value={filters.source} onChange={(e) => set({ source: e.target.value })}>
          <option value="">{tr("Machine and manual")}</option>
          <option value="MANUAL">{tr("Manual only")}</option>
          <option value="DEVICE_PUSH">{tr("Machine (push)")}</option>
          <option value="DEVICE_PULL">{tr("Machine (pull)")}</option>
        </FilterSelect>
        {anyFilter && (
          <Button variant="ghost" size="sm" onClick={() => onFiltersChange({ search: "", deviceId: "", verifyMode: "", source: "", day: "" })}>
            {tr("Clear filters")}
          </Button>
        )}
        <span className="text-[13px] text-ink-2">
          {isLoading ? tr("Loading punches...") : <><strong className="font-semibold text-ink">{total}</strong>{" " + tr("{v}, updating live", { v: total === 1 ? tr("check-in") : tr("check-ins") })}</>}
        </span>
      </FilterBar>

      <DataTable
        columns={columns}
        data={punches}
        isLoading={isLoading}
        serverPagination={pagination}
        columnsKey="person-log"
        emptyMessage={tr("No check-ins found. They appear here as soon as a registered device sends them.")}
      />
      <ManualEntranceDialog open={adding} onClose={() => setAdding(false)} />
    </div>
  );
};
