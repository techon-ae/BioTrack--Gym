import React, { useEffect, useRef, useState } from "react";
import { Button, FormDialog } from "@biometric/ui";
import { tr } from "@/i18n";

interface WebcamDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The captured picture as a JPEG file, ready for the same path as an uploaded file. */
  onCapture: (file: File) => void;
}

/** A plain sentence for why the camera could not start. */
function cameraProblem(err: DOMException): string {
  switch (err.name) {
    case "NotAllowedError":
    case "SecurityError":
      return tr("Camera access was blocked. Allow it in the browser address bar and try again.");
    case "NotReadableError":
    case "AbortError":
      return tr("The camera is in use by another program. Close it and try again.");
    case "NotFoundError":
    case "OverconstrainedError":
    default:
      return tr("No camera was found. Connect a webcam, or use Upload photo.");
  }
}

/** Shows the computer's camera and takes one picture. The camera is released when the dialog closes. */
export const WebcamDialog: React.FC<WebcamDialogProps> = ({ open, onOpenChange, onCapture }) => {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  /** The picture just taken, shown for approval before it is used. */
  const [shot, setShot] = useState<{ file: File; url: string } | null>(null);

  useEffect(() => {
    if (!shot) return;
    return () => URL.revokeObjectURL(shot.url);
  }, [shot]);

  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    setError(null);
    setReady(false);
    setShot(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(tr("This browser cannot use the camera. Open the app over HTTPS or localhost."));
      return;
    }
    // Some cameras refuse the preferred size, so a plain request is tried before giving up.
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .catch((err: DOMException) =>
        err.name === "OverconstrainedError" || err.name === "NotReadableError" ? navigator.mediaDevices.getUserMedia({ video: true, audio: false }) : Promise.reject(err)
      )
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().then(() => setReady(true));
        }
      })
      .catch((err: DOMException) => setError(cameraProblem(err)));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [open]);

  const snap = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d")?.drawImage(v, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], "camera.jpg", { type: "image/jpeg" });
        setShot({ file, url: URL.createObjectURL(file) });
      },
      "image/jpeg",
      0.92
    );
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Take photo")}
      size="sm"
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </Button>
          {shot ? (
            <>
              <Button type="button" variant="outline" onClick={() => setShot(null)}>
                {tr("Retake")}
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  onCapture(shot.file);
                  onOpenChange(false);
                }}
              >
                {tr("Use photo")}
              </Button>
            </>
          ) : (
            <Button type="button" variant="primary" disabled={!ready} onClick={snap}>
              {tr("Capture")}
            </Button>
          )}
        </>
      }
    >
      {error ? (
        <p className="rounded-lg bg-slate-50 p-4 text-sm text-ink-2">{error}</p>
      ) : (
        <div className="relative">
          <video
            ref={video}
            muted
            playsInline
            className={`aspect-video w-full -scale-x-100 rounded-lg bg-slate-900 object-cover ${shot ? "invisible" : ""}`}
          />
          {shot && <img src={shot.url} alt={tr("Preview")} className="absolute inset-0 h-full w-full -scale-x-100 rounded-lg object-cover" />}
        </div>
      )}
    </FormDialog>
  );
};
