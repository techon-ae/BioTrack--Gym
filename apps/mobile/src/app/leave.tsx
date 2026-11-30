import React, { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Palmtree, Plus } from "lucide-react-native";
import { leaveTypeLabel, type LeaveBalance } from "@biometric/shared";
import { Button, Card, Empty, Loaded, Screen, Switcher, T } from "@/components/ui";
import { api } from "@/lib/api";
import { today } from "@/lib/format";
import { colors } from "@/theme";

export default function Leave() {
  const router = useRouter();
  const thisYear = Number(today().slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const leave = useQuery({ queryKey: ["leave", "mine", year], queryFn: () => api<{ year: number; balances: LeaveBalance[] }>(`/leave/mine?year=${year}`) });

  return (
    <Screen back title="My leave" refreshing={leave.isRefetching} onRefresh={() => void leave.refetch()}>
      <Switcher label={String(year)} onPrevious={() => setYear(year - 1)} onNext={() => setYear(year + 1)} nextDisabled={year > thisYear} />
      <Loaded query={leave}>
        {(data) => {
          // Types with an allowance or with something to show.
          const shown = data.balances.filter((b) => b.entitled !== null || b.taken || b.booked || b.pending);
          if (shown.length === 0) {
            return (
              <Card>
                <Empty icon={Palmtree} title="No leave to show" description="Allowances and leave you take appear here." />
              </Card>
            );
          }
          return (
            <>
              {shown.map((b) => (
                <Card key={b.leaveType}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <T weight="semibold" style={{ flex: 1 }}>
                      {leaveTypeLabel(b.leaveType)}
                    </T>
                    <T size={20} weight="semibold" color={colors.primary}>
                      {b.available ?? "No limit"}
                    </T>
                  </View>
                  <T size={13} color={colors.ink2}>
                    {[
                      b.entitled !== null ? `Allowance ${b.entitled + b.adjusted}` : null,
                      `Taken ${b.taken}`,
                      `Booked ${b.booked}`,
                      `Waiting ${b.pending}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </T>
                </Card>
              ))}
            </>
          );
        }}
      </Loaded>
      <Button label="Request leave" icon={Plus} onPress={() => router.push({ pathname: "/request/new", params: { type: "LEAVE" } })} />
    </Screen>
  );
}
