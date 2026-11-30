import React, { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LEAVE_TYPES,
  MANUAL_PUNCH_STATES,
  MAX_REASON_LENGTH,
  REQUEST_TYPE_LABEL,
  isRealDate,
  isWholeDayRequest,
  leaveTypeLabel,
  validateRequest,
  type CustomLeaveType,
  type PunchState,
  type RequestInput,
  type RequestType,
} from "@biometric/shared";
import { DateField, TimeField } from "@/components/DateField";
import { Button, Card, Empty, Field, Notice, Screen, Select } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { PUNCH_STATE_LABEL, today } from "@/lib/format";
import { useSession } from "@/lib/session";
import { UserX } from "lucide-react-native";

const TYPES = Object.keys(REQUEST_TYPE_LABEL) as RequestType[];

export default function NewRequest() {
  const params = useLocalSearchParams<{ type?: string; date?: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const { user } = useSession();
  const startingDate = params.date && isRealDate(params.date) ? params.date : null;

  const [type, setType] = useState<RequestType>(TYPES.includes(params.type as RequestType) ? (params.type as RequestType) : "LEAVE");
  const [leaveType, setLeaveType] = useState<string | null>(null);
  const [punchState, setPunchState] = useState<PunchState | null>(null);
  const [shiftId, setShiftId] = useState<string | null>(null);
  const [startDate, setStartDate] = useState<string | null>(startingDate);
  const [endDate, setEndDate] = useState<string | null>(startingDate);
  const [startTime, setStartTime] = useState<string | null>(null);
  const [endTime, setEndTime] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [problems, setProblems] = useState<string[]>([]);

  const leaveTypes = useQuery({ queryKey: ["leave", "types"], queryFn: () => api<CustomLeaveType[]>("/leave/types"), enabled: type === "LEAVE" });
  const shifts = useQuery({ queryKey: ["shift-options"], queryFn: () => api<{ id: string; name: string }[]>("/requests/shift-options"), enabled: type === "SHIFT_CHANGE" });

  const send = useMutation({
    mutationFn: (body: Record<string, unknown>) => api("/requests/mine", { method: "POST", body }),
    onSuccess: async () => {
      await Promise.all([["requests"], ["leave"]].map((queryKey) => client.invalidateQueries({ queryKey })));
      if (router.canGoBack()) router.back();
      else router.replace("/requests");
    },
  });

  const timed = type === "OVERTIME" || type === "TRAINING";
  const wholeDays = isWholeDayRequest(type);
  const at = (date: string | null, time: string | null) => (date && time ? `${date}T${time}` : null);

  const submit = () => {
    // Only the fields of the chosen type: the server refuses anything extra it cannot use.
    const input: Omit<RequestInput, "employeeId"> = {
      type,
      reason: reason.trim() || null,
      ...(type === "MANUAL_LOG" && { punchTime: at(startDate, startTime), punchState }),
      ...(wholeDays && { startDate, endDate }),
      ...(type === "LEAVE" && { leaveType }),
      ...(type === "SHIFT_CHANGE" && { shiftId }),
      // Overtime and training may end on a later day than they start.
      ...(timed && { startAt: at(startDate, startTime), endAt: at(endDate ?? startDate, endTime) }),
    };
    const found = validateRequest({ ...input, employeeId: user?.employeeId ?? "" });
    if (type === "LEAVE" && !leaveType) found.unshift("Choose the kind of leave.");
    setProblems(found);
    if (found.length) return;
    send.mutate(Object.fromEntries(Object.entries(input).filter(([, v]) => v !== null && v !== undefined && v !== "")));
  };

  if (!user?.employeeId) {
    return (
      <Screen back title="New request">
        <Card>
          <Empty icon={UserX} title="Your login is not linked to an employee record" />
        </Card>
      </Screen>
    );
  }

  const leaveOptions = [
    ...LEAVE_TYPES.map((value) => ({ value: value as string, label: leaveTypeLabel(value) })),
    ...(leaveTypes.data ?? []).filter((t) => t.isActive).map((t) => ({ value: t.name, label: t.name })),
  ];

  return (
    <Screen back title="New request">
      <Card>
        <Select
          label="Type"
          value={type}
          options={TYPES.map((value) => ({ value, label: REQUEST_TYPE_LABEL[value] }))}
          onChange={(next) => {
            setType(next);
            setProblems([]);
            send.reset();
          }}
        />
        {type === "LEAVE" && <Select label="Kind of leave" value={leaveType} options={leaveOptions} onChange={setLeaveType} />}
        {type === "SHIFT_CHANGE" && (
          <>
            <Select label="Shift to work" value={shiftId} options={(shifts.data ?? []).map((s) => ({ value: s.id, label: s.name }))} onChange={setShiftId} />
            <Notice message={shifts.error ? errorMessage(shifts.error) : null} />
          </>
        )}

        {type === "MANUAL_LOG" && (
          <>
            <Select label="Punch" value={punchState} options={MANUAL_PUNCH_STATES.map((value) => ({ value, label: PUNCH_STATE_LABEL[value] }))} onChange={setPunchState} />
            <DateField label="Date" value={startDate} onChange={setStartDate} />
            <TimeField label="Time" value={startTime} onChange={setStartTime} />
          </>
        )}

        {wholeDays && (
          <>
            <DateField
              label="First day"
              value={startDate}
              onChange={(d) => {
                setStartDate(d);
                if (!endDate || endDate < d) setEndDate(d);
              }}
            />
            <DateField label="Last day" value={endDate} onChange={setEndDate} />
          </>
        )}

        {timed && (
          <>
            <DateField
              label="Start date"
              value={startDate}
              onChange={(d) => {
                setStartDate(d);
                if (!endDate || endDate < d) setEndDate(d);
              }}
            />
            <TimeField label="Start" value={startTime} onChange={setStartTime} />
            <DateField label="End date" value={endDate ?? startDate ?? today()} onChange={setEndDate} />
            <TimeField label="End" value={endTime} onChange={setEndTime} />
          </>
        )}

        <Field label="Reason" value={reason} onChangeText={setReason} multiline maxLength={MAX_REASON_LENGTH} />
        <Notice message={problems.join("\n") || (send.error ? errorMessage(send.error) : null)} />
        <Button label="Send request" loading={send.isPending} onPress={submit} />
      </Card>
    </Screen>
  );
}
