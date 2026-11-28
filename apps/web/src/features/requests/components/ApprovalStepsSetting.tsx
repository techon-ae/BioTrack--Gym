import React from "react";
import { UserCheck } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Switch, toast } from "@biometric/ui";
import { SettingRow } from "@/components/SettingRow";
import { errorMessage } from "@/lib/error-message";
import { requestsApi } from "../services/requests.service";

/** Company admin: requests need the manager's approval first, then HR's final approval. */
export const ApprovalStepsSetting: React.FC = () => {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["requests", "settings"], queryFn: requestsApi.settings });
  const save = useMutation({
    mutationFn: (twoStepApproval: boolean) => requestsApi.saveSettings({ twoStepApproval }),
    onSuccess: (data) => {
      queryClient.setQueryData(["requests", "settings"], data);
      toast.success(data.twoStepApproval ? "Requests now need the manager, then HR." : "One approval now decides a request.");
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the approval setting.")),
  });

  return (
    <SettingRow
      icon={UserCheck}
      title="Two-step approval"
      controlId="two-step"
      description="Requests need the manager's approval, then HR's. A company admin can give the final approval for people with no manager."
      control={
        <Switch
          id="two-step"
          checked={settings.data?.twoStepApproval ?? false}
          disabled={!settings.data || save.isPending}
          onCheckedChange={(v) => save.mutate(v)}
        />
      }
    />
  );
};
