import React, { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldOff } from "lucide-react-native";
import { AttendanceMonth } from "@/components/AttendanceMonth";
import { PunchList } from "@/components/lists";
import { Avatar, Card, Empty, Loading, MoreRows, Notice, Screen, Segmented, loadMore } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { today } from "@/lib/format";
import { useDay, usePunches, useTeamAccess } from "@/lib/queries";

/** One employee's attendance and punches, for people allowed to see them. */
export default function Employee() {
  const { id, name, code } = useLocalSearchParams<{ id: string; name?: string; code?: string }>();
  const access = useTeamAccess();
  const client = useQueryClient();
  const [tab, setTab] = useState<"attendance" | "punches">(access.attendance ? "attendance" : "punches");
  const showPunches = tab === "punches" && access.punches;
  const punches = usePunches(id, 30, showPunches);
  // Punch times are shown in the person's branch time zone.
  const day = useDay(id, today(), access.attendance);

  return (
    <Screen
      back
      title={name || "Employee"}
      subtitle={code}
      action={<Avatar name={name || "?"} size={44} />}
      onRefresh={() => void client.invalidateQueries()}
      onEndReached={showPunches ? loadMore(punches) : undefined}
    >
      {access.attendance && access.punches && (
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "attendance", label: "Attendance" },
            { value: "punches", label: "Punches" },
          ]}
        />
      )}
      {tab === "attendance" && access.attendance ? (
        <AttendanceMonth employeeId={id} />
      ) : showPunches ? (
        <>
          {punches.items ? (
            <PunchList punches={punches.items} timeZone={day.data?.timeZone} />
          ) : punches.error ? (
            <Notice message={errorMessage(punches.error)} />
          ) : (
            <Loading />
          )}
          <MoreRows list={punches} />
        </>
      ) : (
        <Card>
          <Empty icon={ShieldOff} title="You cannot see this employee's records" />
        </Card>
      )}
    </Screen>
  );
}
