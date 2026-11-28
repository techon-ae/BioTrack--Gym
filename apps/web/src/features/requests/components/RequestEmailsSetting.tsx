import React from "react";
import { Mail } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Switch, toast } from "@biometric/ui";
import { SettingRow } from "@/components/SettingRow";
import { errorMessage } from "@/lib/error-message";
import { requestsApi } from "../services/requests.service";

/** Company admin: email approvers about waiting requests, and the employee about the decision. */
export const RequestEmailsSetting: React.FC = () => {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["requests", "settings"], queryFn: requestsApi.settings });
  const save = useMutation({
    mutationFn: (requestEmails: boolean) => requestsApi.saveSettings({ requestEmails }),
    onSuccess: (data) => {
      queryClient.setQueryData(["requests", "settings"], data);
      toast.success(data.requestEmails ? "Request emails turned on." : "Request emails turned off.");
    },
    onError: (err) => toast.error(errorMessage(err, "Could not save the email setting.")),
  });

  return (
    <SettingRow
      icon={Mail}
      title="Email about requests"
      controlId="request-emails"
      description={
        <>
          Approvers are told when a request waits; the employee is told the decision.
          {settings.data && !settings.data.emailAvailable && (
            <span className="block font-medium">Email is not set up on the server yet, so nothing is sent.</span>
          )}
        </>
      }
      control={
        <Switch
          id="request-emails"
          checked={settings.data?.requestEmails ?? false}
          disabled={!settings.data || save.isPending}
          onCheckedChange={(v) => save.mutate(v)}
        />
      }
    />
  );
};
