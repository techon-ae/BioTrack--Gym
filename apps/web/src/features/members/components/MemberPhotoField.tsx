import React, { useEffect, useRef, useState } from "react";
import { Button, Camera, User, toast } from "@biometric/ui";
import { MEMBER_PHOTO_TYPES } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { resizeToJpeg } from "../lib/resize-image";
import { WebcamDialog } from "./WebcamDialog";
import { tr } from "@/i18n";

interface MemberPhotoFieldProps {
  /** The newly chosen photo (already shrunk), or null. */
  photo: Blob | null;
  onChange: (photo: Blob | null) => void;
  /** The photo already saved for this member (editing), shown until a new one is chosen. */
  existingUrl?: string | null;
  /** Set when the saved photo should be removed on save. */
  removeExisting?: boolean;
  onRemoveExisting?: (remove: boolean) => void;
}

/** Picks a photo, shrinks it in the browser and shows a preview. */
export const MemberPhotoField: React.FC<MemberPhotoFieldProps> = ({
  photo,
  onChange,
  existingUrl = null,
  removeExisting = false,
  onRemoveExisting,
}) => {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  useEffect(() => {
    if (!photo) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      onChange(await resizeToJpeg(file));
      onRemoveExisting?.(false);
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not use this photo.")));
    }
  };

  const shown = preview ?? (removeExisting ? null : existingUrl);
  const hasPhoto = Boolean(photo) || (Boolean(existingUrl) && !removeExisting);

  return (
    <div className="flex flex-col items-center gap-2" title={tr("Shown as the member picture in the app.")}>
      <div className="flex flex-col items-center gap-2">
        <div className="w-24 h-24 rounded-full bg-slate-50 border border-dashed border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
          {shown ? <img src={shown} alt={tr("Member")} className="w-full h-full object-cover" /> : <User className="w-9 h-9 text-slate-400" />}
        </div>
        <div className="flex flex-wrap justify-center gap-1">
          <Button variant="outline" size="sm" type="button" onClick={() => input.current?.click()}>
            {hasPhoto ? tr("Change") : tr("Upload photo")}
          </Button>
          <Button variant="outline" size="sm" type="button" onClick={() => setCameraOpen(true)}>
            <Camera className="me-1 h-3.5 w-3.5" />
            {tr("Take photo")}
          </Button>
          {hasPhoto && (
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => {
                onChange(null);
                if (existingUrl) onRemoveExisting?.(true);
              }}
            >
              {tr("Remove")}
            </Button>
          )}
        </div>
        <WebcamDialog open={cameraOpen} onOpenChange={setCameraOpen} onCapture={(file) => void pick(file)} />
        <input
          ref={input}
          id="member-photo"
          type="file"
          accept={MEMBER_PHOTO_TYPES.join(",")}
          className="hidden"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
};
