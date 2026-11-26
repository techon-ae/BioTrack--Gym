import React from "react";
import { ShieldCheck } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, Switch, toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { requestsApi } from "../services/requests.service";

/** Company admin: requests need the manager's approval first, then HR's final approval. */
export const ApprovalStepsCard: React.FC = () => {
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
    <Card className="mt-6 max-w-2xl border border-slate-200 bg-white p-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600" aria-hidden="true">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <label htmlFor="two-step" className="text-base font-semibold text-slate-900">
            Two-step approval
          </label>
          <p className="mt-0.5 text-sm text-slate-500">
            Leave, missed punches, overtime and training need the manager's approval first, then HR's. A manager's approval alone does not
            change attendance. A company admin can still give the final approval for people with no manager. Anyone with the right can reject at either step.
          </p>
        </div>
        <Switch
          id="two-step"
          checked={settings.data?.twoStepApproval ?? false}
          disabled={!settings.data || save.isPending}
          onCheckedChange={(v) => save.mutate(v)}
        />
      </div>
    </Card>
  );
};
