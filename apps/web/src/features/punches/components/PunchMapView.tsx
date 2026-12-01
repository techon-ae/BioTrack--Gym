import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { Avatar, Badge, DatePicker, EmptyState, SearchField, Skeleton, cn, formatInstantTime } from "@biometric/ui";
import { LocationMap } from "@/components/LocationMap";
import { errorMessage } from "@/lib/error-message";
import { localToday } from "@/lib/local-date";
import { STATE_LABEL, distanceText, insideArea, isLocated, lineToOffice, officeLayers, punchMarker, type LocatedPunch } from "../lib/punch-map";
import { punchesApi } from "../services/punches.service";
import { PunchPlace } from "./PunchPlace";

/** The most punches one day's map holds (the API's page limit). */
const DAY_LIMIT = 200;

/** One day's app punches: every person as a pin on the map, with the list beside it. */
export const PunchMapView: React.FC<{ branchId: string | null }> = ({ branchId }) => {
  const [date, setDate] = useState(localToday);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["punches", "map", date, branchId],
    queryFn: () => punchesApi.getPunches({ page: 1, pageSize: DAY_LIMIT, branchId: branchId ?? undefined, appOnly: true, day: date }),
    refetchInterval: date === localToday() ? 30_000 : false,
  });

  const punches = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (query.data?.items ?? []).filter(isLocated).filter((p) => !term || (p.employeeName ?? "").toLowerCase().includes(term));
  }, [query.data, search]);
  const selected = punches.find((p) => String(p.id) === selectedId) ?? null;

  const time = (p: LocatedPunch) => formatInstantTime(p.punchedAt, { timeZone: p.timeZone ?? undefined });
  const { markers, circles, lines } = useMemo(() => {
    const office = officeLayers(punches);
    return {
      markers: [...office.markers, ...punches.map((p) => punchMarker(p, formatInstantTime(p.punchedAt, { timeZone: p.timeZone ?? undefined })))],
      circles: selected
        ? [...office.circles, { lat: selected.location.lat, lng: selected.location.lng, radiusM: selected.location.accuracyM, tone: "accuracy" as const }]
        : office.circles,
      lines: selected ? lineToOffice(selected) : [],
    };
  }, [punches, selected]);

  const outside = punches.filter((p) => insideArea(p) === false).length;
  const people = new Set(punches.map((p) => p.employeeId)).size;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-48">
          <DatePicker id="punch-map-date" value={date} max={localToday()} onChange={(next) => next && setDate(next)} />
        </div>
        <SearchField value={search} onValueChange={setSearch} placeholder="Search a person..." />
        <div className="ml-auto flex flex-wrap gap-2">
          <Badge variant="neutral">{punches.length} app punches</Badge>
          <Badge variant="neutral">{people} people</Badge>
          {outside > 0 && <Badge variant="warning">{outside} outside the area</Badge>}
        </div>
      </div>
      {query.error && <p role="alert" className="text-sm text-bad">{errorMessage(query.error, "Could not load the punches.")}</p>}
      {(query.data?.total ?? 0) > DAY_LIMIT && <p className="text-xs text-warn">Only the latest {DAY_LIMIT} punches of this day are shown. Pick a branch to narrow them.</p>}

      <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="max-h-[34rem] overflow-y-auto rounded-3xl bg-white p-2 shadow-card">
          {query.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : punches.length === 0 ? (
            <EmptyState icon={MapPin} title="No app punches" description="Punches made from the phone app on this day appear here." />
          ) : (
            <ul>
              {punches.map((p) => {
                const on = String(p.id) === selectedId;
                const inside = insideArea(p);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSelectedId(on ? null : String(p.id))}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                        on ? "bg-primary-soft" : "hover:bg-row-hover"
                      )}
                    >
                      <Avatar name={p.employeeName ?? "?"} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{p.employeeName ?? "Unknown"}</span>
                        <span className="block truncate text-xs text-ink-2">{p.location.address || distanceText(p) || p.branchName}</span>
                      </span>
                      <span className="text-right">
                        <span className="block text-sm font-semibold tabular-nums text-ink">{time(p)}</span>
                        <span className={cn("block text-[11px] font-medium", inside === false ? "text-warn" : "text-ink-3")}>
                          {STATE_LABEL[p.state] ?? "Punch"}
                          {inside === false ? ", outside" : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="space-y-4">
          <LocationMap
            label="Map of app punches"
            className="h-[34rem]"
            markers={markers}
            circles={circles}
            lines={lines}
            selectedId={selectedId}
            onSelect={(id) => !id.startsWith("office:") && setSelectedId(id)}
          />
          {selected && (
            <div className="rounded-3xl bg-white p-5 shadow-card">
              <p className="mb-2 text-sm font-semibold text-ink">{selected.employeeName}</p>
              <PunchPlace key={selected.id} punch={selected} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
