import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Camera, CreditCard, FormDialog, FormField, Fingerprint, Input, Select, ToggleGroup, ToggleGroupItem, User, toast } from "@biometric/ui";
import { deviceCommandSupport, type MemberRecord } from "@biometric/shared";
import { API_BASE_URL } from "@/lib/api-client";
import { errorMessage } from "@/lib/error-message";
import { devicesApi } from "@/features/devices/services/devices.service";
import { deviceControlApi } from "@/features/access-control/services/access-control.service";
import { tr } from "@/i18n";
import { membersApi } from "../services/members.service";
import { membersKeys } from "../hooks/useMembers";
import { resizeToJpeg } from "../lib/resize-image";

interface MemberBioModalProps {
  member: MemberRecord | null;
  onClose: () => void;
}

type Tab = "finger" | "face" | "card";

/**
 * One window for a member's biometrics: enrol a fingerprint on a terminal, take a face photo with
 * the computer's camera, and set the card number. Fingerprints are scanned on the terminal itself:
 * a web page cannot read a USB scanner, so there is no scanner option here.
 */
export const MemberBioModal: React.FC<MemberBioModalProps> = ({ member, onClose }) => {
  const [tab, setTab] = useState<Tab>("finger");
  useEffect(() => setTab("finger"), [member?.id]);
  if (!member) return null;

  return (
    <FormDialog
      open
      size="md"
      onOpenChange={(o) => !o && onClose()}
      title={tr("Biometrics")}
      description={tr("{name} ({code})", { name: [member.firstName, member.lastName].filter(Boolean).join(" "), code: member.memberCode })}
    >
      <div className="space-y-4 py-2">
        <ToggleGroup type="single" variant="segmented" value={tab} onValueChange={(v) => v && setTab(v as Tab)} aria-label={tr("Biometric type")}>
          <ToggleGroupItem value="finger"><Fingerprint className="h-4 w-4" aria-hidden="true" />{tr("Fingerprint")}</ToggleGroupItem>
          <ToggleGroupItem value="face"><Camera className="h-4 w-4" aria-hidden="true" />{tr("Face photo")}</ToggleGroupItem>
          <ToggleGroupItem value="card"><CreditCard className="h-4 w-4" aria-hidden="true" />{tr("Card")}</ToggleGroupItem>
        </ToggleGroup>
        {tab === "finger" && <FingerTab member={member} />}
        {tab === "face" && <FaceTab member={member} />}
        {tab === "card" && <CardTab member={member} />}
      </div>
    </FormDialog>
  );
};

/** Fingers as the terminal numbers them (0 to 9), shown as two rows of five. */
const FINGER_ROWS = [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]];

const FingerTab: React.FC<{ member: MemberRecord }> = ({ member }) => {
  const [deviceId, setDeviceId] = useState("");
  const [finger, setFinger] = useState(6);
  const devices = useQuery({ queryKey: ["devices", "bio-enroll"], queryFn: () => devicesApi.getDevices() });

  // Only terminals of the member's branch that take remote enrolment (the server connects to them).
  const usable = useMemo(
    () =>
      (devices.data ?? []).filter(
        (d) => d.isActive && d.branchId === member.branchId && !!d.ipAddress && deviceCommandSupport("ENROLL", d.protocol ?? "").ok
      ),
    [devices.data, member.branchId]
  );
  useEffect(() => {
    if (!usable.some((d) => d.id === deviceId)) setDeviceId(usable[0]?.id ?? "");
  }, [usable, deviceId]);

  const start = useMutation({
    mutationFn: () => deviceControlApi.run(deviceId, { kind: "ENROLL", memberId: member.id, finger }),
    onSuccess: (res) => toast.success(res.message),
    onError: (err) => toast.error(errorMessage(err, tr("Could not start the enrolment."))),
  });

  if (devices.isLoading) return <p className="text-sm text-ink-2">{tr("Loading devices...")}</p>;
  if (usable.length === 0) {
    return (
      <p className="rounded-xl bg-slate-50 p-4 text-sm text-ink-2">
        {tr("No terminal in this member's branch can take a remote enrolment. Add a ZKTeco terminal with an IP address that the server can reach, or enrol the finger on the terminal itself.")}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <Select label={tr("Terminal")} value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
        {usable.map((d) => (
          <option key={d.id} value={d.id}>{d.name}</option>
        ))}
      </Select>
      <FormField label={tr("Finger")} hint={tr("Numbered as the terminal counts them, 0 to 9.")}>
        <div className="space-y-2">
          {FINGER_ROWS.map((row) => (
            <ToggleGroup key={row[0]} type="single" value={String(finger)} onValueChange={(v) => v !== "" && setFinger(Number(v))} aria-label={tr("Finger")}>
              {row.map((n) => (
                <ToggleGroupItem key={n} value={String(n)} className="h-10 w-12" aria-label={tr("Finger {n}", { n })}>
                  {n}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          ))}
        </div>
      </FormField>
      <p className="text-sm text-ink-2">
        {tr("The member is written to the terminal and it asks for the finger. Press Start, then ask the person to place the finger on the terminal three times.")}
      </p>
      <Button type="button" onClick={() => start.mutate()} disabled={!deviceId || start.isPending}>
        {start.isPending ? tr("Starting...") : tr("Start enrolment")}
      </Button>
    </div>
  );
};

const FaceTab: React.FC<{ member: MemberRecord }> = ({ member }) => {
  const queryClient = useQueryClient();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shot, setShot] = useState<Blob | null>(null);
  const [shotUrl, setShotUrl] = useState<string | null>(null);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setLive(false);
  };
  useEffect(() => stop, []);
  useEffect(() => {
    if (!shot) return setShotUrl(null);
    const url = URL.createObjectURL(shot);
    setShotUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [shot]);

  const startCamera = async () => {
    setError(null);
    setShot(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      return setError(tr("This browser cannot use a camera here. Open the site over HTTPS or on localhost."));
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 640 } }, audio: false });
      stream.current = s;
      setLive(true);
      // The video element exists once `live` is set; attach on the next frame.
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
      });
    } catch {
      setError(tr("The camera could not be opened. Allow camera access for this site and try again."));
    }
  };

  const capture = async () => {
    const el = video.current;
    if (!el || !el.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    canvas.getContext("2d")?.drawImage(el, 0, 0);
    const raw = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (!raw) return setError(tr("Could not take the picture."));
    try {
      setShot(await resizeToJpeg(new File([raw], "face.jpg", { type: "image/jpeg" })));
      stop();
    } catch (err) {
      setError(errorMessage(err, tr("Could not use this photo.")));
    }
  };

  const save = useMutation({
    mutationFn: () => membersApi.uploadPhoto(member.id, shot!),
    onSuccess: () => {
      toast.success(tr("Photo saved. It goes to the terminals of this branch with the next sync."));
      queryClient.invalidateQueries({ queryKey: membersKeys.members });
      setShot(null);
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not save the photo."))),
  });

  const saved = member.photoUpdatedAt ? `${API_BASE_URL}/members/${member.id}/photo?v=${new Date(member.photoUpdatedAt).getTime()}` : null;
  const shown = shotUrl ?? saved;

  return (
    <div className="space-y-4">
      <div className="mx-auto flex h-64 w-64 items-center justify-center overflow-hidden rounded-2xl bg-slate-50 ring-1 ring-slate-200">
        {live ? (
          <video ref={video} className="h-full w-full -scale-x-100 object-cover" muted playsInline />
        ) : shown ? (
          <img src={shown} alt={tr("Face photo")} className="h-full w-full object-cover" />
        ) : (
          <User className="h-12 w-12 text-slate-300" aria-hidden="true" />
        )}
      </div>
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {!live && (
          <Button type="button" variant="outline" onClick={startCamera}>
            <Camera className="h-4 w-4" aria-hidden="true" />
            {shot || saved ? tr("Retake") : tr("Open camera")}
          </Button>
        )}
        {live && (
          <Button type="button" onClick={capture}>
            <Camera className="h-4 w-4" aria-hidden="true" />
            {tr("Take picture")}
          </Button>
        )}
        {shot && (
          <Button type="button" onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? tr("Saving...") : tr("Save photo")}
          </Button>
        )}
      </div>
      <p className="text-center text-xs text-ink-3">
        {tr("The photo is the member's picture and, on terminals that take photos, their face. Face the camera in good light, one person only.")}
      </p>
    </div>
  );
};

const CardTab: React.FC<{ member: MemberRecord }> = ({ member }) => {
  const queryClient = useQueryClient();
  const [card, setCard] = useState(member.cardNo ?? "");
  useEffect(() => setCard(member.cardNo ?? ""), [member.id, member.cardNo]);
  const valid = /^[0-9]{0,10}$/.test(card);
  const changed = card !== (member.cardNo ?? "");

  const save = useMutation({
    mutationFn: () => membersApi.updateMember(member.id, { cardNo: card }),
    onSuccess: () => {
      toast.success(tr("Card number saved. It goes to the terminals with the next sync."));
      queryClient.invalidateQueries({ queryKey: membersKeys.members });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Could not save the card number."))),
  });

  return (
    <div className="space-y-4">
      <Input
        label={tr("Card number")}
        inputMode="numeric"
        maxLength={10}
        value={card}
        onChange={(e) => setCard(e.target.value.trim())}
        error={valid ? undefined : tr("Card number must be digits only")}
      />
      <p className="text-xs text-ink-3">{tr("Digits as the terminal reads them from the card, up to 10. Leave empty to remove the card.")}</p>
      <Button type="button" onClick={() => save.mutate()} disabled={!valid || !changed || save.isPending}>
        {save.isPending ? tr("Saving...") : tr("Save card number")}
      </Button>
      <p className="text-xs text-ink-3">{tr("Reading a card by swiping it on a terminal is not available yet. Type the number printed or read from the card.")}</p>
    </div>
  );
};
