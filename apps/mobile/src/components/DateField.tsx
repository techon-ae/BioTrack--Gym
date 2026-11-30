import React, { useState } from "react";
import { View } from "react-native";
import { formatClock, formatDate, monthStart, today } from "@/lib/format";
import { Calendar } from "./Calendar";
import { Button, PickerBox, Select, Sheet } from "./ui";

/** A date chosen from a month calendar. Value: "YYYY-MM-DD". */
export const DateField: React.FC<{
  label: string;
  value: string | null;
  onChange: (date: string) => void;
  max?: string;
  /** Leaves the year out where two fields share a line. */
  short?: boolean;
}> = ({ label, value, onChange, max, short }) => {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => monthStart(value ?? today()));

  return (
    <>
      <PickerBox
        label={label}
        value={value ? formatDate(value, !short) : null}
        placeholder="Choose a date"
        onPress={() => {
          setMonth(monthStart(value ?? today()));
          setOpen(true);
        }}
      />
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        <Calendar
          month={month}
          onMonth={setMonth}
          max={max}
          selected={value}
          onSelect={(date) => {
            onChange(date);
            setOpen(false);
          }}
        />
        <Button label="Cancel" variant="outline" onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
};

const two = (n: number) => String(n).padStart(2, "0");

/** A clock time chosen as hour and minute. Value: "HH:MM" (24 hour). */
export const TimeField: React.FC<{ label: string; value: string | null; onChange: (time: string) => void }> = ({ label, value, onChange }) => {
  const [hour, minute] = value ? value.split(":") : [null, null];
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ flex: 1 }}>
        <Select
          label={`${label}: hour`}
          value={hour}
          placeholder="Hour"
          // "1 PM" or "13", following the account's time format.
          options={Array.from({ length: 24 }, (_, h) => ({ value: two(h), label: formatClock(`${two(h)}:00`).replace(":00", "") }))}
          onChange={(h) => onChange(`${h}:${minute ?? "00"}`)}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Select
          label="Minute"
          value={minute}
          placeholder="Minute"
          options={Array.from({ length: 60 }, (_, m) => ({ value: two(m), label: two(m) }))}
          onChange={(m) => onChange(`${hour ?? "09"}:${m}`)}
        />
      </View>
    </View>
  );
};
