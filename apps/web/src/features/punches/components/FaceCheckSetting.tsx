import React from "react";
import { ScanFace } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Switch, toast } from "@biometric/ui";
import { SettingRow } from "@/components/SettingRow";
import { errorMessage } from "@/lib/error-message";
import { faceApi } from "../services/face.service";

/** Company admin: punches from the phone app need a face check against the employee's photo. */
export const FaceCheckSetting: React.FC = () => {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["face", "settings"], queryFn: faceApi.settings });
  const save = useMutation({
    mutationFn: faceApi.saveSettings,
    onSuccess: (data) => {
      queryClient.setQueryData(["face", "settings"], data);
      toast.success(data.enabled ? "App punches now need a face check." : "App punches no longer check faces.");
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the face check setting.")),
  });
  const data = settings.data;

  return (
    <SettingRow
      icon={ScanFace}
      title="Face check for app punches"
      controlId="face-check"
      description={
        data && !data.available
          ? "The face service is not set up on this server."
          : `Compares two pictures from the phone with the employee's photo. Each person agrees in the app first. Pictures are deleted after ${data?.selfieDays ?? 30} days.`
      }
      control={
        <Switch
          id="face-check"
          checked={data?.enabled ?? false}
          // Switching off stays possible when the service is gone, so people are not stuck.
          disabled={!data || save.isPending || (!data.available && !data.enabled)}
          onCheckedChange={(v) => save.mutate(v)}
        />
      }
    />
  );
};
