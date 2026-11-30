import React, { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react-native";
import { MAX_REASON_LENGTH, REQUEST_MODULE, REQUEST_TYPE_LABEL, canDecide, type RequestAction, type RequestDetail } from "@biometric/shared";
import { Badge, Button, Card, Field, Loaded, Notice, Screen, Sheet, T } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { describeWhen, formatStamp } from "@/lib/format";
import { createCan } from "@/lib/permissions";
import { useSession } from "@/lib/session";
import { colors } from "@/theme";

const ACTION_LABEL: Record<RequestAction, string> = {
  CREATED: "Added",
  AUTO_APPROVED: "Approved at once",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  REVOKED: "Revoked",
  MANAGER_APPROVED: "Approved by the manager",
};

type Decision = "approve" | "reject";

export default function RequestScreen() {
  const { id, mine } = useLocalSearchParams<{ id: string; mine?: string }>();
  const own = mine === "1";
  const { user } = useSession();
  const client = useQueryClient();
  const [asking, setAsking] = useState<Decision | null>(null);
  const [note, setNote] = useState("");

  const path = `/requests${own ? "/mine" : ""}/${encodeURIComponent(id)}`;
  const request = useQuery({ queryKey: ["requests", "detail", own, id], queryFn: () => api<RequestDetail>(path) });

  const decide = useMutation({
    mutationFn: (action: Decision) =>
      api<RequestDetail>(`/requests/${encodeURIComponent(id)}/${action}`, { method: "POST", body: note.trim() ? { note: note.trim() } : {} }),
    onSettled: () => {
      setAsking(null);
      setNote("");
      return Promise.all([["requests"], ["attendance"], ["day"]].map((queryKey) => client.invalidateQueries({ queryKey })));
    },
  });

  return (
    <Screen back title="Request" refreshing={request.isRefetching} onRefresh={() => void request.refetch()}>
      <Loaded query={request}>
        {(r) => {
          const when = describeWhen(r);
          // The server also refuses deciding one's own request and out-of-turn approvals.
          const decidable = !own && canDecide(r.status) && r.employeeId !== user?.employeeId && createCan(user)(REQUEST_MODULE[r.type], "update");
          return (
            <>
              <Card>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <T size={18} weight="semibold" style={{ flex: 1 }}>
                    {REQUEST_TYPE_LABEL[r.type]}
                  </T>
                  <Badge status={r.status} />
                </View>
                {!own && <Detail label="Employee" value={[r.employeeName, r.employeeCode, r.departmentName, r.branchName].filter(Boolean).join(" · ")} />}
                <Detail label="When" value={[when.main, when.sub].filter(Boolean).join("\n")} />
                <Detail label="Reason" value={r.reason || "None given"} />
              </Card>

              <Card>
                <T weight="semibold">History</T>
                {r.history.map((h) => (
                  <View key={h.id}>
                    <T weight="medium">{ACTION_LABEL[h.action]}</T>
                    <T size={12} color={colors.ink2}>
                      {[h.byName, formatStamp(h.createdAt)].filter(Boolean).join(" · ")}
                    </T>
                    {h.note ? <T size={13}>{h.note}</T> : null}
                  </View>
                ))}
              </Card>

              <Notice message={decide.error ? errorMessage(decide.error) : null} />
              {decidable && (
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <Button style={{ flex: 1 }} variant="outline" icon={X} label="Reject" onPress={() => setAsking("reject")} />
                  <Button style={{ flex: 1 }} icon={Check} label="Approve" onPress={() => setAsking("approve")} />
                </View>
              )}

              <Sheet visible={asking !== null} title={asking === "reject" ? "Reject this request?" : "Approve this request?"} onClose={() => !decide.isPending && setAsking(null)}>
                <T color={colors.ink2}>
                  {r.employeeName}: {REQUEST_TYPE_LABEL[r.type].toLowerCase()}, {when.main}
                </T>
                <Field label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={MAX_REASON_LENGTH} />
                <Button
                  label={asking === "reject" ? "Reject" : "Approve"}
                  variant={asking === "reject" ? "danger" : "primary"}
                  loading={decide.isPending}
                  onPress={() => asking && decide.mutate(asking)}
                />
                <Button label="Cancel" variant="outline" disabled={decide.isPending} onPress={() => setAsking(null)} />
              </Sheet>
            </>
          );
        }}
      </Loaded>
    </Screen>
  );
}

const Detail: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View>
    <T size={12} weight="medium" color={colors.ink2}>
      {label}
    </T>
    <T>{value}</T>
  </View>
);
