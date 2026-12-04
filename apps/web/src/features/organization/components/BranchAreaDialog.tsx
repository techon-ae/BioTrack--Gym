import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, Crosshair, FormDialog, FormField, FormSection, Input, toast } from "@biometric/ui";
import { GEOFENCE_DEFAULT_M, GEOFENCE_MAX_M, GEOFENCE_MIN_M } from "@biometric/shared";
import { LocationMap } from "@/components/LocationMap";
import { errorMessage } from "@/lib/error-message";
import { organizationApi, type BranchItem } from "../services/organization.service";
import { organizationKeys } from "../hooks/useOrganization";
import { PunchPlacesEditor, placeProblem, type DraftPlace } from "./PunchPlacesEditor";

const IPV4_OR_6 = /^(\d{1,3}(\.\d{1,3}){3}|[0-9a-f:]+)$/i;

/**
 * The punching area of a branch for the phone app: a point (clicked on the map, taken from this
 * computer, or pasted), a radius, and optionally the office network IPs.
 */
export const BranchAreaDialog: React.FC<{ branch: BranchItem | null; onClose: () => void }> = ({ branch, onClose }) => {
  const queryClient = useQueryClient();
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radius, setRadius] = useState(String(GEOFENCE_DEFAULT_M));
  const [ips, setIps] = useState("");
  const [locating, setLocating] = useState(false);
  const [places, setPlaces] = useState<DraftPlace[]>([]);
  // The place the next map click sets; null: the branch itself.
  const [picking, setPicking] = useState<number | null>(null);

  useEffect(() => {
    if (!branch) return;
    setLat(branch.latitude?.toString() ?? "");
    setLng(branch.longitude?.toString() ?? "");
    setRadius(String(branch.geofenceRadiusM ?? GEOFENCE_DEFAULT_M));
    setIps((branch.allowedIps ?? []).join(", "));
    setPlaces((branch.places ?? []).map((p) => ({ ...p, radiusM: String(p.radiusM) })));
    setPicking(null);
  }, [branch]);

  const save = useMutation({
    mutationFn: (body: Parameters<typeof organizationApi.updateBranchLocation>[1]) => organizationApi.updateBranchLocation(branch!.id, body),
    onSuccess: (res) => {
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the punching area.")),
  });

  const setPoint = (nextLat: number, nextLng: number) => {
    if (picking !== null) {
      setPlaces((all) => all.map((p, i) => (i === picking ? { ...p, lat: Number(nextLat.toFixed(6)), lng: Number(nextLng.toFixed(6)) } : p)));
      setPicking(null);
      return;
    }
    setLat(nextLat.toFixed(6));
    setLng(nextLng.toFixed(6));
  };

  const useHere = () => {
    if (!navigator.geolocation) return toast.error("This browser cannot share its location.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPoint(p.coords.latitude, p.coords.longitude);
        setLocating(false);
        toast.success(`Location set (within ${Math.round(p.coords.accuracy)} m). Click the map to correct it.`);
      },
      (e) => {
        setLocating(false);
        toast.error(e.code === e.PERMISSION_DENIED ? "Location access was blocked in the browser." : "Could not get the location.");
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  /** Pasting "25.1972, 55.2744" (as Google Maps copies it) into either box fills both. */
  const pastePair = (value: string, set: (v: string) => void) => {
    const m = value.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) {
      setLat(m[1]);
      setLng(m[2]);
    } else set(value);
  };

  const ipList = ips.split(/[\s,]+/).filter(Boolean);
  const latN = lat.trim() === "" ? null : Number(lat);
  const lngN = lng.trim() === "" ? null : Number(lng);
  const radiusN = Number(radius);
  const errors: string[] = [];
  if ((latN === null) !== (lngN === null)) errors.push("Enter both latitude and longitude, or leave both empty.");
  if (latN !== null && (Number.isNaN(latN) || latN < -90 || latN > 90)) errors.push("Latitude must be between -90 and 90.");
  if (lngN !== null && (Number.isNaN(lngN) || lngN < -180 || lngN > 180)) errors.push("Longitude must be between -180 and 180.");
  if (!Number.isInteger(radiusN) || radiusN < GEOFENCE_MIN_M || radiusN > GEOFENCE_MAX_M) {
    errors.push(`Radius must be a whole number from ${GEOFENCE_MIN_M} to ${GEOFENCE_MAX_M} metres.`);
  }
  if (ipList.some((ip) => !IPV4_OR_6.test(ip))) errors.push("Office IPs must be IP addresses, separated by commas.");
  const badPlace = placeProblem(places);
  if (badPlace) errors.push(badPlace);

  const pointOk = latN !== null && lngN !== null && Math.abs(latN) <= 90 && Math.abs(lngN) <= 180;
  const placed = useMemo(() => places.flatMap((p, i) => (p.lat === null || p.lng === null ? [] : [{ ...p, lat: p.lat, lng: p.lng, number: i + 1 }])), [places]);
  const markers = useMemo(
    () => [
      ...(pointOk ? [{ id: "office", lat: latN!, lng: lngN!, label: "HQ", tone: "office" as const }] : []),
      ...placed.map((p) => ({ id: `place-${p.number}`, lat: p.lat, lng: p.lng, label: String(p.number), tone: "office" as const, title: p.name })),
    ],
    [pointOk, latN, lngN, placed]
  );
  const circles = useMemo(
    () => [
      ...(pointOk && radiusN > 0 ? [{ lat: latN!, lng: lngN!, radiusM: Math.min(radiusN, GEOFENCE_MAX_M), tone: "area" as const }] : []),
      ...placed.map((p) => ({ lat: p.lat, lng: p.lng, radiusM: Math.min(Number(p.radiusM) || 0, GEOFENCE_MAX_M), tone: "area" as const })),
    ],
    [pointOk, latN, lngN, radiusN, placed]
  );

  return (
    <FormDialog
      open={branch !== null}
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={`Punching area: ${branch?.name ?? ""}`}
      description='Click the map on your building. People whose rules allow "Only at their branch" can punch from the app inside the circle.'
      onSubmit={(e) => {
        e.preventDefault();
        if (errors.length === 0) {
          save.mutate({
            latitude: latN,
            longitude: lngN,
            radiusM: radiusN,
            allowedIps: ipList,
            places: places.map((p) => ({ name: p.name.trim(), lat: p.lat!, lng: p.lng!, radiusM: Number(p.radiusM) })),
          });
        }
      }}
      submitLabel="Save area"
      isLoading={save.isPending}
      submitDisabled={errors.length > 0}
    >
      <FormSection columns={1}>
        {branch && <LocationMap label="Choose the branch location" markers={markers} circles={circles} onPick={setPoint} />}
        <FormField label={`Radius: ${radiusN || 0} m`} htmlFor="area-radius-range" hint="200 m suits one building; 300 to 500 m a campus or yard. Under 100 m fails indoors, where GPS drifts.">
          <input
            id="area-radius-range"
            type="range"
            min={GEOFENCE_MIN_M}
            max={1000}
            step={10}
            value={Math.min(radiusN || GEOFENCE_MIN_M, 1000)}
            onChange={(e) => setRadius(e.target.value)}
            className="w-full accent-primary"
          />
        </FormField>
        <Button type="button" variant="outline" size="sm" onClick={useHere} isLoading={locating} className="gap-1.5">
          <Crosshair className="h-4 w-4" aria-hidden="true" />
          Use my current location
        </Button>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Latitude" htmlFor="area-lat">
            <Input id="area-lat" inputMode="decimal" value={lat} placeholder="25.197200" onChange={(e) => pastePair(e.target.value, setLat)} />
          </FormField>
          <FormField label="Longitude" htmlFor="area-lng">
            <Input id="area-lng" inputMode="decimal" value={lng} placeholder="55.274400" onChange={(e) => pastePair(e.target.value, setLng)} />
          </FormField>
          <FormField label="Radius in metres" htmlFor="area-radius" required>
            <Input id="area-radius" type="number" min={GEOFENCE_MIN_M} max={GEOFENCE_MAX_M} value={radius} onChange={(e) => setRadius(e.target.value)} />
          </FormField>
        </div>
        <PunchPlacesEditor places={places} onChange={setPlaces} picking={picking} onPicking={setPicking} />
        <FormField label="Office network IPs" htmlFor="area-ips" hint="Optional. When set, app punches must come from these public IPs (the office internet). Separate with commas.">
          <Input id="area-ips" value={ips} placeholder="203.0.113.10" onChange={(e) => setIps(e.target.value)} />
        </FormField>
        {errors.length > 0 && (
          <ul className="space-y-0.5 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
      </FormSection>
    </FormDialog>
  );
};
