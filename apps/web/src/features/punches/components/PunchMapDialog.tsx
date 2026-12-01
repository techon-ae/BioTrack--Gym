import React, { useMemo } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, formatInstantTime } from "@biometric/ui";
import { LocationMap } from "@/components/LocationMap";
import { lineToOffice, officeLayers, punchMarker, type LocatedPunch } from "../lib/punch-map";
import { PunchPlace } from "./PunchPlace";

/** One app punch on the map, beside its branch's punching area. */
export const PunchMapDialog: React.FC<{ punch: LocatedPunch | null; onClose: () => void }> = ({ punch, onClose }) => (
  <Dialog open={punch !== null} onOpenChange={(open) => !open && onClose()}>
    <DialogContent className="max-w-2xl">
      {punch && <Content punch={punch} />}
    </DialogContent>
  </Dialog>
);

const Content: React.FC<{ punch: LocatedPunch }> = ({ punch }) => {
  const { markers, circles, lines } = useMemo(() => {
    const office = officeLayers([punch]);
    const { lat, lng, accuracyM } = punch.location;
    return {
      markers: [...office.markers, punchMarker(punch, formatInstantTime(punch.punchedAt, { timeZone: punch.timeZone ?? undefined }))],
      circles: [...office.circles, { lat, lng, radiusM: accuracyM, tone: "accuracy" as const }],
      lines: lineToOffice(punch),
    };
  }, [punch]);

  return (
    <div className="space-y-4">
      <div>
        <DialogTitle className="text-lg font-semibold text-ink">{punch.employeeName ?? "Punch"}</DialogTitle>
        <DialogDescription className="text-sm text-ink-2">
          Where this punch was made from the phone app{punch.branchName ? `, ${punch.branchName}` : ""}.
        </DialogDescription>
      </div>
      <LocationMap label="Where the punch was made" markers={markers} circles={circles} lines={lines} selectedId={String(punch.id)} />
      <PunchPlace punch={punch} />
    </div>
  );
};
