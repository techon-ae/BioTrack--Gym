import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Crosshair,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  toast,
} from "@biometric/ui";
import { GEOFENCE_DEFAULT_M, GEOFENCE_MAX_M, GEOFENCE_MIN_M } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { organizationApi, type BranchItem } from "../services/organization.service";

const IPV4_OR_6 = /^(\d{1,3}(\.\d{1,3}){3}|[0-9a-f:]+)$/i;

/**
 * The punching area of a branch, used by web clock-in: a point (picked here or pasted from a
 * map), a radius, and optionally the office network IPs.
 */
export const BranchAreaDialog: React.FC<{ branch: BranchItem | null; onClose: () => void }> = ({ branch, onClose }) => {
  const queryClient = useQueryClient();
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radius, setRadius] = useState(String(GEOFENCE_DEFAULT_M));
  const [ips, setIps] = useState("");
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!branch) return;
    setLat(branch.latitude?.toString() ?? "");
    setLng(branch.longitude?.toString() ?? "");
    setRadius(String(branch.geofenceRadiusM ?? GEOFENCE_DEFAULT_M));
    setIps((branch.allowedIps ?? []).join(", "));
  }, [branch]);

  const save = useMutation({
    mutationFn: (body: Parameters<typeof organizationApi.updateBranchLocation>[1]) =>
      organizationApi.updateBranchLocation(branch!.id, body),
    onSuccess: (res) => {
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: ["organization"] });
      onClose();
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the punching area.")),
  });

  const useHere = () => {
    if (!navigator.geolocation) return toast.error("This browser cannot share its location.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLat(p.coords.latitude.toFixed(6));
        setLng(p.coords.longitude.toFixed(6));
        setLocating(false);
        toast.success(`Location set (within ${Math.round(p.coords.accuracy)} m).`);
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

  return (
    <Dialog open={branch !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (errors.length === 0) save.mutate({ latitude: latN, longitude: lngN, radiusM: radiusN, allowedIps: ipList });
          }}
        >
          <DialogHeader>
            <DialogTitle>Punching area: {branch?.name}</DialogTitle>
            <DialogDescription>
              People whose rules allow "Only at their branch" can punch from the app inside this circle. Easiest: open
              this at the office and press "Use my current location".
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <Button type="button" variant="outline" size="sm" onClick={useHere} isLoading={locating} className="gap-1.5">
              <Crosshair className="h-4 w-4" aria-hidden="true" />
              Use my current location
            </Button>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Latitude" htmlFor="area-lat" hint="Or paste both numbers from Google Maps.">
                <Input id="area-lat" inputMode="decimal" value={lat} placeholder="25.197200" onChange={(e) => pastePair(e.target.value, setLat)} />
              </FormField>
              <FormField label="Longitude" htmlFor="area-lng">
                <Input id="area-lng" inputMode="decimal" value={lng} placeholder="55.274400" onChange={(e) => pastePair(e.target.value, setLng)} />
              </FormField>
            </div>
            <FormField
              label="Radius in metres"
              htmlFor="area-radius"
              required
              hint="200 m suits one building; 300 to 500 m a campus or yard. Under 100 m fails indoors, where GPS drifts."
            >
              <Input id="area-radius" type="number" min={GEOFENCE_MIN_M} max={GEOFENCE_MAX_M} value={radius} onChange={(e) => setRadius(e.target.value)} />
            </FormField>
            <FormField
              label="Office network IPs"
              htmlFor="area-ips"
              hint="Optional. When set, app punches must come from these public IPs (the office internet). Separate with commas."
            >
              <Input id="area-ips" value={ips} placeholder="203.0.113.10" onChange={(e) => setIps(e.target.value)} />
            </FormField>
            {latN !== null && lngN !== null && !Number.isNaN(latN) && !Number.isNaN(lngN) && (
              <a
                href={`https://maps.google.com/?q=${latN},${lngN}`}
                target="_blank"
                rel="noreferrer"
                className="inline-block text-sm font-medium text-blue-700 hover:underline"
              >
                Check this point on a map
              </a>
            )}
            {errors.length > 0 && (
              <ul className="space-y-0.5 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={errors.length > 0} isLoading={save.isPending}>
              Save area
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
