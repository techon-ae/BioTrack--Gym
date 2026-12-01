import React, { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { Fingerprint, Inbox } from "lucide-react-native";
import { REQUEST_TYPE_LABEL, isLeavingPunch, type RequestItem } from "@biometric/shared";
import { PUNCH_STATE_LABEL, describeWhen, formatInstantDate, formatTime } from "@/lib/format";
import type { PunchItem } from "@/lib/queries";
import { colors } from "@/theme";
import { PunchMap } from "./PunchMap";
import { Avatar, Badge, Button, Card, Empty, ListCard, Loading, MoreRows, Notice, Row, Sheet, T, type PagedState } from "./ui";

/** Punches under a heading for each day. */
export const PunchList: React.FC<{ punches: PunchItem[]; timeZone?: string }> = ({ punches, timeZone }) => {
  // The app punch whose place is open on the map.
  const [shown, setShown] = useState<PunchItem | null>(null);
  if (punches.length === 0) {
    return (
      <Card>
        <Empty icon={Fingerprint} title="No punches yet" description="Punches appear here a moment after a machine or the app is used." />
      </Card>
    );
  }
  const days = new Map<string, PunchItem[]>();
  for (const p of punches) {
    const day = formatInstantDate(p.punchedAt, timeZone);
    days.set(day, [...(days.get(day) ?? []), p]);
  }
  return (
    <>
      {[...days].map(([day, list]) => (
        <View key={day} style={{ gap: 8 }}>
          <T size={12} weight="semibold" color={colors.ink2} style={{ paddingHorizontal: 4 }}>
            {day}
          </T>
          <ListCard>
            {list.map((p) => {
              const manual = p.source === "MANUAL";
              const revoked = manual && p.requestStatus !== "APPROVED";
              const from = manual ? (revoked ? "Manual log, not approved" : "Manual log") : p.source === "WEB" ? "From the app" : (p.deviceName ?? "Machine");
              return (
                <Row
                  key={p.id}
                  icon={Fingerprint}
                  title={PUNCH_STATE_LABEL[p.state] ?? "Punch"}
                  subtitle={[from, p.location?.address, p.remark].filter(Boolean).join(" · ")}
                  struck={revoked}
                  onPress={p.location ? () => setShown(p) : undefined}
                  right={<T weight="semibold">{formatTime(p.punchedAt, timeZone)}</T>}
                />
              );
            })}
          </ListCard>
        </View>
      ))}
      <Sheet
        visible={shown !== null}
        title={shown ? `${PUNCH_STATE_LABEL[shown.state] ?? "Punch"}, ${formatTime(shown.punchedAt, shown.timeZone ?? timeZone)}` : "Punch"}
        onClose={() => setShown(null)}
      >
        {shown?.remark ? <T size={13}>Remark: {shown.remark}</T> : null}
        {shown?.location && (
          <PunchMap place={shown.location} office={shown.office ?? null} initials={isLeavingPunch(shown.state) ? "OUT" : "IN"} limited={Boolean(shown.office)} height={260} />
        )}
      </Sheet>
    </>
  );
};

interface RequestListState extends PagedState {
  items: RequestItem[] | undefined;
  error: unknown;
  refetch: () => unknown;
}

export const RequestList: React.FC<{ list: RequestListState; mine: boolean; empty: string }> = ({ list, mine, empty }) => {
  const router = useRouter();
  if (!list.items) {
    if (!list.error) return <Loading />;
    return (
      <Card>
        <Notice message={list.error instanceof Error ? list.error.message : "Could not load the requests."} />
        <Button label="Try again" variant="outline" onPress={() => void list.refetch()} />
      </Card>
    );
  }
  return (
    <>
      {Boolean(list.error) && <Notice tone="warning" message="Could not refresh. This may be out of date." />}
      {list.items.length === 0 ? (
        <Card>
          <Empty icon={Inbox} title={empty} />
        </Card>
      ) : (
        <ListCard>
          {list.items.map((r) => {
            const when = describeWhen(r);
            return (
              <Row
                key={r.id}
                left={mine ? undefined : <Avatar name={r.employeeName} />}
                title={mine ? REQUEST_TYPE_LABEL[r.type] : r.employeeName}
                subtitle={[mine ? null : REQUEST_TYPE_LABEL[r.type], when.main, when.sub].filter(Boolean).join(" · ")}
                right={<Badge status={r.status} label={r.status === "PENDING" && r.managerApprovedAt ? "With HR" : undefined} />}
                onPress={() => router.push({ pathname: "/request/[id]", params: { id: r.id, mine: mine ? "1" : "0" } })}
              />
            );
          })}
        </ListCard>
      )}
      <MoreRows list={list} />
    </>
  );
};
