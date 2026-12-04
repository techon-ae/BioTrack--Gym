import React from "react";
import { MapPin, Plus, Trash2 } from "lucide-react";
import { Button, FormField, Input } from "@biometric/ui";
import { GEOFENCE_DEFAULT_M, GEOFENCE_MAX_M, GEOFENCE_MIN_M, MAX_PUNCH_PLACES } from "@biometric/shared";

/** A place being edited: no point until it is chosen on the map. */
export interface DraftPlace {
  name: string;
  lat: number | null;
  lng: number | null;
  radiusM: string;
}

export const newPlace = (): DraftPlace => ({ name: "", lat: null, lng: null, radiusM: String(GEOFENCE_DEFAULT_M) });

export const placeProblem = (places: DraftPlace[]): string | null => {
  for (const [i, p] of places.entries()) {
    const radius = Number(p.radiusM);
    if (!p.name.trim()) return `Give place ${i + 1} a name.`;
    if (p.lat === null || p.lng === null) return `Choose place ${i + 1} on the map.`;
    if (!Number.isInteger(radius) || radius < GEOFENCE_MIN_M || radius > GEOFENCE_MAX_M) {
      return `Place ${i + 1}: radius must be ${GEOFENCE_MIN_M} to ${GEOFENCE_MAX_M} metres.`;
    }
  }
  return null;
};

interface Props {
  places: DraftPlace[];
  onChange: (places: DraftPlace[]) => void;
  /** The place the next map click sets; null: the click sets the branch itself. */
  picking: number | null;
  onPicking: (index: number | null) => void;
}

/** Other places this branch's people may punch at: a second site, a warehouse, a client. */
export const PunchPlacesEditor: React.FC<Props> = ({ places, onChange, picking, onPicking }) => {
  const set = (index: number, change: Partial<DraftPlace>) => onChange(places.map((p, i) => (i === index ? { ...p, ...change } : p)));

  return (
    <div className="space-y-3 rounded-2xl bg-panel p-4">
      <div>
        <p className="text-sm font-semibold text-ink">Other punch places</p>
        <p className="text-xs text-ink-2">People of this branch may also punch inside these circles.</p>
      </div>
      {places.map((p, i) => (
        <div key={i} className="grid items-end gap-3 rounded-xl bg-white p-3 sm:grid-cols-[1fr_7rem_auto]">
          <FormField label={`Place ${i + 1} name`} htmlFor={`place-name-${i}`} required>
            <Input id={`place-name-${i}`} value={p.name} maxLength={60} placeholder="North site" onChange={(e) => set(i, { name: e.target.value })} />
          </FormField>
          <FormField label="Radius (m)" htmlFor={`place-radius-${i}`}>
            <Input id={`place-radius-${i}`} type="number" min={GEOFENCE_MIN_M} max={GEOFENCE_MAX_M} value={p.radiusM} onChange={(e) => set(i, { radiusM: e.target.value })} />
          </FormField>
          <div className="flex items-center gap-2">
            <Button type="button" variant={picking === i ? "primary" : "outline"} size="sm" onClick={() => onPicking(picking === i ? null : i)} className="gap-1.5">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {picking === i ? "Click the map" : p.lat === null ? "Set on map" : "Move"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Remove place ${i + 1}`}
              onClick={() => {
                onPicking(null);
                onChange(places.filter((_, j) => j !== i));
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ))}
      {places.length < MAX_PUNCH_PLACES && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => {
            onChange([...places, newPlace()]);
            onPicking(places.length);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add place
        </Button>
      )}
    </div>
  );
};
