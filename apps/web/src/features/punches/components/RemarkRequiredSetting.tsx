import React from "react";
import { MessageSquareText } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Switch, toast } from "@biometric/ui";
import { SettingRow } from "@/components/SettingRow";
import { apiClient } from "@/lib/api-client";
import { errorMessage } from "@/lib/error-message";

interface AppPunchSettings {
  remarkRequired: boolean;
}

/** Company admin: every punch from the phone app needs a written note. */
export const RemarkRequiredSetting: React.FC = () => {
  const queryClient = useQueryClient();
  const key = ["app-punch-settings"];
  const settings = useQuery({ queryKey: key, queryFn: () => apiClient<AppPunchSettings>("/app-punch-settings") });
  const save = useMutation({
    mutationFn: (remarkRequired: boolean) => apiClient<AppPunchSettings>("/app-punch-settings", { method: "PUT", body: JSON.stringify({ remarkRequired }) }),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      toast.success(data.remarkRequired ? "App punches now need a remark." : "The remark is optional again.");
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the setting.")),
  });

  return (
    <SettingRow
      icon={MessageSquareText}
      title="Remark on every app punch"
      controlId="punch-remark"
      description="People must write a short note with each punch from the phone app."
      control={<Switch id="punch-remark" checked={settings.data?.remarkRequired ?? false} disabled={!settings.data || save.isPending} onCheckedChange={(v) => save.mutate(v)} />}
    />
  );
};
