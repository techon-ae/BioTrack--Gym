import React, { useCallback, useState } from "react";
import {
  AlertTriangle,
  Binary,
  HelpCircle,
  Loader2,
  StatCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@biometric/ui";
import type { PinRow } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import type { CanFn } from "../../auth/lib/permissions";
import { useDebounced, usePinList } from "../hooks/usePins";
import { ChangePinDialog, type PinTarget } from "./ChangePinDialog";
import { MachinesTab } from "./MachinesTab";
import { PinTable } from "./PinTable";
import { UnknownPinsTab } from "./UnknownPinsTab";

const PAGE_SIZE = 25;

interface PinsViewProps {
  can: CanFn;
  /** The branch picked in the header, if any. */
  branch: { id: string; name: string } | null;
  /** The header search: part of a name, code or PIN. */
  search: string;
}

/**
 * Biometric PINs: the number each person is known by on the machines. See and change them,
 * fix PINs the machines sent that nobody owns, and choose which machines receive employees.
 */
export const PinsView: React.FC<PinsViewProps> = ({ can, branch, search }) => {
  const [page, setPage] = useState(1);
  const [changing, setChanging] = useState<PinTarget | null>(null);
  const searchText = useDebounced(search.trim());
  const canUpdate = can("biometric_pins", "update");

  const [context, setContext] = useState(`${searchText}|${branch?.id ?? ""}`);
  if (context !== `${searchText}|${branch?.id ?? ""}`) {
    setContext(`${searchText}|${branch?.id ?? ""}`);
    setPage(1);
  }

  const list = usePinList({ search: searchText || null, branchId: branch?.id ?? null, page, pageSize: PAGE_SIZE });
  const s = list.data?.summary;
  const onChange = useCallback(
    (r: PinRow) => setChanging({ employeeId: r.employeeId, name: r.employeeName, pin: r.pin }),
    []
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="People with a PIN" value={s?.withPin ?? "-"} hint="Everyone who works here now" icon={Binary} />
        <StatCard
          label="Waiting for machines"
          value={s?.waiting ?? "-"}
          hint="Sent, not yet confirmed by a machine"
          icon={Loader2}
          tone="bg-amber-50 text-amber-600"
        />
        <StatCard
          label="Problems on machines"
          value={s?.failed ?? "-"}
          hint="A machine refused or cannot take the PIN"
          icon={AlertTriangle}
          tone="bg-rose-50 text-rose-600"
        />
        <StatCard
          label="Unknown PINs"
          value={s?.unknownPins ?? "-"}
          hint="Sent by a machine, owned by nobody"
          icon={HelpCircle}
          tone="bg-orange-50 text-orange-600"
        />
      </div>

      <Tabs defaultValue="people">
        <TabsList aria-label="Biometric PINs">
          <TabsTrigger value="people">Employees</TabsTrigger>
          <TabsTrigger value="unknown">
            Unknown PINs
            {(s?.unknownPins ?? 0) > 0 && (
              <span className="ml-1.5 rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-800">
                {s?.unknownPins}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="machines">Machines</TabsTrigger>
        </TabsList>

        <TabsContent value="people" className="pt-5">
          {list.isError ? (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {errorMessage(list.error, "Could not load PINs. Check your connection and try again.")}
            </p>
          ) : (
            <PinTable
              rows={list.data?.items ?? []}
              onChange={canUpdate ? onChange : undefined}
              pagination={{ page, pageSize: PAGE_SIZE, total: list.data?.total ?? 0, onPageChange: setPage }}
              emptyMessage={
                list.isLoading
                  ? "Loading PINs..."
                  : searchText
                    ? `No one matching "${searchText}".`
                    : "No employees yet. Add people on the Employees page; each gets a PIN there."
              }
            />
          )}
        </TabsContent>
        <TabsContent value="unknown" className="pt-5">
          <UnknownPinsTab canAssign={canUpdate} />
        </TabsContent>
        <TabsContent value="machines" className="pt-5">
          <MachinesTab canManage={can("devices", "update")} />
        </TabsContent>
      </Tabs>

      <ChangePinDialog target={changing} onClose={() => setChanging(null)} />
    </div>
  );
};
