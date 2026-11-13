import React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RequestFormDialog, type RequestPreset } from "../../requests/components/RequestFormDialog";
import { useRequestMutations } from "../../requests/hooks/useRequests";

interface AddPunchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Person, time and direction to start with (for example from the day check). */
  preset?: RequestPreset;
}

/**
 * HR or an admin adds a missed punch directly. It is saved as an approved manual log, so it
 * counts at once, shows who added it, keeps its history and can be revoked from Requests.
 */
export const AddPunchDialog: React.FC<AddPunchDialogProps> = ({ open, onOpenChange, preset }) => {
  const queryClient = useQueryClient();
  const { create } = useRequestMutations(false);

  return (
    <RequestFormDialog
      open={open}
      onOpenChange={onOpenChange}
      type="MANUAL_LOG"
      mine={false}
      canAutoApprove
      forceApprove
      preset={preset}
      isSaving={create.isPending}
      onSubmit={(payload) =>
        create.mutate(payload, {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["punches"] });
            queryClient.invalidateQueries({ queryKey: ["attendance"] });
            onOpenChange(false);
          },
        })
      }
    />
  );
};
