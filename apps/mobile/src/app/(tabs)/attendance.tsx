import React from "react";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { AttendanceMonth } from "@/components/AttendanceMonth";
import { Screen } from "@/components/ui";

export default function Attendance() {
  const client = useQueryClient();
  const refreshing = useIsFetching({ queryKey: ["attendance", null] }) > 0;
  return (
    <Screen
      tab
      title="My attendance"
      refreshing={refreshing}
      onRefresh={() => void Promise.all([["attendance"], ["day"]].map((queryKey) => client.invalidateQueries({ queryKey })))}
    >
      <AttendanceMonth employeeId={null} />
    </Screen>
  );
}
