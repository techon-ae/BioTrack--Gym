import React, { useEffect, useRef, useState } from "react";
import { Button, FormField, User, toast } from "@biometric/ui";
import { EMPLOYEE_PHOTO_TYPES } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { resizeToJpeg } from "../lib/resize-image";

interface EmployeePhotoFieldProps {
  /** The chosen photo (already shrunk), or null. */
  photo: Blob | null;
  onChange: (photo: Blob | null) => void;
}

/** Picks a photo, shrinks it in the browser and shows a preview. */
export const EmployeePhotoField: React.FC<EmployeePhotoFieldProps> = ({ photo, onChange }) => {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);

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
    } catch (err) {
      toast.error(errorMessage(err, "Could not use this photo."));
    }
  };

  return (
    <FormField label="Photo" htmlFor="employee-photo" hint="Shown as the employee picture in the app.">
      <div className="flex items-center gap-3">
        <div className="w-16 h-16 rounded-full bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
          {preview ? <img src={preview} alt="Employee" className="w-full h-full object-cover" /> : <User className="w-7 h-7 text-slate-400" />}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" type="button" onClick={() => input.current?.click()}>
            {photo ? "Change" : "Upload photo"}
          </Button>
          {photo && (
            <Button variant="ghost" size="sm" type="button" onClick={() => onChange(null)}>
              Remove
            </Button>
          )}
        </div>
        <input
          ref={input}
          id="employee-photo"
          type="file"
          accept={EMPLOYEE_PHOTO_TYPES.join(",")}
          className="hidden"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
    </FormField>
  );
};
