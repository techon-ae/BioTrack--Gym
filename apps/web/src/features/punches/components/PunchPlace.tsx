import React, { useState } from "react";
import { ExternalLink, ScanFace } from "lucide-react";
import { Badge, Button, formatInstantDateTime } from "@biometric/ui";
import { API_BASE_URL } from "@/lib/api-client";
import { STATE_LABEL, distanceText, insideArea, type LocatedPunch } from "../lib/punch-map";

/** What is known about where and how one app punch was made. */
export const PunchPlace: React.FC<{ punch: LocatedPunch }> = ({ punch }) => {
  const [showPicture, setShowPicture] = useState(false);
  const inside = insideArea(punch);
  const { lat, lng, accuracyM, address } = punch.location;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="neutral">{STATE_LABEL[punch.state] ?? "Punch"}</Badge>
        {inside !== null && <Badge variant={inside ? "success" : "warning"}>{inside ? "Inside the area" : "Outside the area"}</Badge>}
        <span className="text-sm font-semibold tabular-nums text-ink">{formatInstantDateTime(punch.punchedAt, { seconds: true, timeZone: punch.timeZone ?? undefined })}</span>
      </div>
      <div>
        <p className="text-sm font-medium text-ink">{address || "No address was recorded"}</p>
        <p className="text-xs text-ink-2">
          {[distanceText(punch), `accurate to ${accuracyM} m`].filter(Boolean).join(", ")}
        </p>
        <p className="font-mono text-[11px] text-ink-3">
          {lat.toFixed(6)}, {lng.toFixed(6)}
        </p>
      </div>
      {punch.remark && <p className="rounded-xl bg-panel px-3 py-2 text-sm text-ink">Remark: {punch.remark}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          Open in Google Maps
        </a>
        {punch.hasPicture && !showPicture && (
          // Asked for on purpose: every look at a face picture is written to the activity log.
          <Button variant="outline" size="sm" onClick={() => setShowPicture(true)} className="ml-auto gap-1.5">
            <ScanFace className="h-4 w-4" aria-hidden="true" />
            Show face picture
          </Button>
        )}
      </div>
      {showPicture && (
        <img
          src={`${API_BASE_URL}/face/punches/${punch.id}/picture`}
          crossOrigin="use-credentials"
          alt={`Picture taken when ${punch.employeeName ?? "this person"} punched`}
          className="max-h-64 rounded-2xl border border-line"
        />
      )}
    </div>
  );
};
