/** One day's app punches on a map: tap a pin or a name to see the place. */
import React, { useState } from "react";
import { View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { MapPin, ShieldOff } from "lucide-react-native";
import { distanceMeters, formatDistance, isLeavingPunch } from "@biometric/shared";
import { PunchMap } from "@/components/PunchMap";
import { PlaceMap, type MapPin as Pin, type MapRing } from "@/components/PlaceMap";
import { Avatar, Badge, Card, Empty, ListCard, Loaded, Row, Screen, Switcher, T } from "@/components/ui";
import { api, query } from "@/lib/api";
import { PUNCH_STATE_LABEL, addDays, formatDate, formatTime, today } from "@/lib/format";
import { useTeamAccess, type Page, type PunchItem } from "@/lib/queries";
import { colors } from "@/theme";

type Located = PunchItem & { location: NonNullable<PunchItem["location"]> };

const initials = (name: string | null | undefined) =>
  (name ?? "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

const outside = (p: Located) => Boolean(p.office && distanceMeters(p.location, p.office) > p.office.radiusM);

export default function PunchMapScreen() {
  const access = useTeamAccess();
  const [date, setDate] = useState(today);
  const [selected, setSelected] = useState<string | null>(null);
  const punches = useQuery({
    queryKey: ["punches", "map", date],
    queryFn: () => api<Page<PunchItem>>(`/punches${query({ source: "WEB", fromDay: date, toDay: date, page: 1, pageSize: 200 })}`),
    enabled: access.punches,
    refetchInterval: date === today() ? 60_000 : false,
  });

  if (!access.punches) {
    return (
      <Screen back title="Punch map">
        <Card>
          <Empty icon={ShieldOff} title="You cannot read punches" />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen back title="Punch map" refreshing={punches.isRefetching} onRefresh={() => void punches.refetch()}>
      <Switcher
        label={date === today() ? "Today" : formatDate(date, true)}
        onPrevious={() => {
          setDate(addDays(date, -1));
          setSelected(null);
        }}
        onNext={() => {
          setDate(addDays(date, 1));
          setSelected(null);
        }}
        nextDisabled={date >= today()}
      />
      <Loaded query={punches}>
        {(data) => {
          const located = data.items.filter((p): p is Located => Boolean(p.location));
          if (located.length === 0) {
            return (
              <Card>
                <Empty icon={MapPin} title="No app punches" description="Punches made from the phone app on this day appear here." />
              </Card>
            );
          }
          const chosen = located.find((p) => String(p.id) === selected) ?? null;
          const offices = new Map(located.filter((p) => p.office).map((p) => [`${p.office!.lat},${p.office!.lng}`, p.office!]));
          const pins: Pin[] = [
            ...[...offices].map(([key, o]) => ({ id: `office:${key}`, lat: o.lat, lng: o.lng, label: "HQ", color: colors.primary })),
            ...located.map((p) => ({
              id: String(p.id),
              lat: p.location.lat,
              lng: p.location.lng,
              label: initials(p.employeeName),
              color: outside(p) ? colors.bad : isLeavingPunch(p.state) ? colors.brandInk : colors.ok,
            })),
          ];
          const rings: MapRing[] = [...offices.values()].map((o) => ({ lat: o.lat, lng: o.lng, radiusM: o.radiusM, kind: "area" }));
          const away = located.filter(outside).length;
          return (
            <>
              <PlaceMap label="Map of this day's app punches" pins={pins} rings={rings} height={340} selectedId={selected} onSelect={(id) => !id.startsWith("office:") && setSelected(id)} />
              <T size={13} color={colors.ink2} center>
                {located.length} punches{away ? `, ${away} outside the office area` : ""}
              </T>
              {chosen && (
                <Card>
                  <T weight="semibold">{chosen.employeeName}</T>
                  <T size={13} color={colors.ink2}>
                    {[PUNCH_STATE_LABEL[chosen.state], chosen.remark].filter(Boolean).join(" · ")}
                  </T>
                  <PunchMap place={chosen.location} office={chosen.office ?? null} initials={initials(chosen.employeeName)} limited={Boolean(chosen.office)} />
                </Card>
              )}
              <ListCard>
                {located.map((p) => (
                  <Row
                    key={p.id}
                    left={<Avatar name={p.employeeName ?? "?"} />}
                    title={p.employeeName ?? "Unknown"}
                    subtitle={[PUNCH_STATE_LABEL[p.state], p.location.address || (p.location.distanceM !== null ? `${formatDistance(p.location.distanceM)} from the office` : null), p.remark].filter(Boolean).join(" · ")}
                    right={
                      <View style={{ alignItems: "flex-end", gap: 4 }}>
                        <T weight="semibold">{formatTime(p.punchedAt, p.timeZone ?? undefined)}</T>
                        {outside(p) && <Badge status="ABSENT" label="Outside" />}
                      </View>
                    }
                    onPress={() => setSelected(String(p.id))}
                  />
                ))}
              </ListCard>
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}
