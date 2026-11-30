/** One report line as a phone card (the web shows a wide table). */
import React from "react";
import { StyleSheet, View } from "react-native";
import { STATUS_LETTER, REPORT_STATUS_LABEL, type ReportColumn, type ReportDayStatus, type ReportDefinition, type ReportRow } from "@biometric/shared";
import { cellDisplay, gridDay } from "@/lib/reports";
import { colors } from "@/theme";
import { Avatar, Badge, Card, T } from "./ui";

/** Columns that name the row, shown in the card's heading and not again below. */
const HEADING = ["employee", "code", "branch", "department", "date", "week", "month", "group", "status"];
const DAY_KEY = /^d\d+$/;

export const ReportCard: React.FC<{ def: ReportDefinition; columns: ReportColumn[]; row: ReportRow }> = ({ def, columns, row }) => {
  const show = (key: string) => {
    const column = columns.find((c) => c.key === key);
    return column ? cellDisplay(column, row[key]) : "";
  };
  const person = show("employee");
  // The first column that identifies the line, for reports that are not one line per person.
  const title = person || show("department") || show("group") || show("date") || show(columns[0]?.key ?? "");
  const subtitle = [show("date"), show("week") && `Week of ${show("week")}`, show("month"), show("code"), person ? show("department") : show("branch")]
    .filter((v) => v && v !== title)
    .join(" · ");
  const status = row.status ? String(row.status) : null;
  const details = columns.filter((c) => !HEADING.includes(c.key) && !DAY_KEY.test(c.key) && c !== columns.find((x) => cellDisplay(x, row[x.key]) === title));
  const filled = details.map((c) => ({ column: c, text: cellDisplay(c, row[c.key]) })).filter((d) => d.text);
  const days = columns.filter((c) => DAY_KEY.test(c.key));

  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {person ? <Avatar name={person} /> : null}
        <View style={{ flex: 1 }}>
          <T weight="semibold">{title}</T>
          {subtitle ? (
            <T size={12} color={colors.ink2}>
              {subtitle}
            </T>
          ) : null}
        </View>
        {status && <Badge status={status} label={REPORT_STATUS_LABEL[status as ReportDayStatus]} />}
      </View>

      {days.length > 0 && (
        <View style={styles.days}>
          {days.map((c) => {
            const day = gridDay(row[c.key]);
            const [number] = c.label.split(" ");
            const [inTime, outTime] = day.times ? day.text.split("-") : [];
            return (
              <View key={c.key} style={[styles.day, def.grid === "times" && { minHeight: 54 }, { backgroundColor: day.bg }]}>
                <T size={10} color={colors.ink2}>
                  {number}
                </T>
                {day.times ? (
                  <>
                    <T size={10} weight="semibold" color={day.fg}>
                      {inTime}
                    </T>
                    <T size={10} color={day.fg}>
                      {outTime}
                    </T>
                  </>
                ) : (
                  <T size={11} weight="semibold" color={day.fg}>
                    {day.text || "·"}
                  </T>
                )}
              </View>
            );
          })}
        </View>
      )}
      {def.grid === "status" && (
        <T size={11} color={colors.ink3}>
          {(Object.keys(STATUS_LETTER) as ReportDayStatus[]).map((s) => `${STATUS_LETTER[s]} ${REPORT_STATUS_LABEL[s]}`).join("  ·  ")}
        </T>
      )}

      {filled.length > 0 && (
        <View style={styles.details}>
          {filled.map(({ column, text }) => (
            // Long text takes the whole width.
            <View key={column.key} style={[styles.detail, text.length > 18 && { flexBasis: "100%" }]}>
              <T size={11} color={colors.ink2}>
                {column.label}
              </T>
              <T size={13} weight="semibold">
                {text}
              </T>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
};

const styles = StyleSheet.create({
  days: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  day: { width: "13%", flexGrow: 1, maxWidth: "13.6%", borderRadius: 8, alignItems: "center", justifyContent: "center", paddingVertical: 3 },
  details: { flexDirection: "row", flexWrap: "wrap", rowGap: 10 },
  detail: { flexBasis: "33.3%", paddingRight: 8 },
});
