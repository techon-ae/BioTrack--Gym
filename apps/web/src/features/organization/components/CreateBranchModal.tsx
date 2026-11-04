import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Input,
  Button,
} from "@biometric/ui";

interface CreateBranchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchData: {
    name: string;
    username: string;
    password: string;
  };
  onDataChange: (data: { name: string; username: string; password: string }) => void;
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

export const CreateBranchModal: React.FC<CreateBranchModalProps> = ({
  open,
  onOpenChange,
  branchData,
  onDataChange,
  onSubmit,
  isLoading,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create New Branch (Area A)</DialogTitle>
          <DialogDescription>
            Timezone is copied from company. A Branch Admin user is created in the same atomic transaction. Plan limits are checked under lock.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Branch Name *
            </label>
            <Input
              value={branchData.name}
              onChange={(e) => onDataChange({ ...branchData, name: e.target.value })}
              placeholder="e.g. Dubai Internet City Hub"
              required
            />
          </div>

          <div className="pt-2 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-900 block mb-2">
              Branch Admin Credentials
            </span>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Admin Username *
                </label>
                <Input
                  value={branchData.username}
                  onChange={(e) => onDataChange({ ...branchData, username: e.target.value })}
                  placeholder="e.g. branchadmin_dubai"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Admin Password *
                </label>
                <Input
                  type="password"
                  value={branchData.password}
                  onChange={(e) => onDataChange({ ...branchData, password: e.target.value })}
                  placeholder="Secure Branch Password"
                  required
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" disabled={isLoading}>
              {isLoading ? "Creating Branch..." : "Create Branch"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

