import React from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Skeleton,
} from "@biometric/ui";
import type { MessageKind, MessageOptions } from "../services/messages.service";
import {
  MAX_CONTENT_LENGTH,
  type MessageFormState,
} from "../hooks/useMessages";
import {
  PrivateRecipientFields,
  PublicTargetFields,
  type EmployeePickerProps,
} from "./MessageRecipientFields";

interface MessageComposeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: MessageFormState;
  onFormChange: (form: MessageFormState) => void;
  options?: MessageOptions;
  isLoadingOptions: boolean;
  employeePicker: EmployeePickerProps;
  onSubmit: (e: React.FormEvent) => void;
  isLoading: boolean;
}

const KIND_OPTIONS: { value: MessageKind; label: string; hint: string }[] = [
  { value: "PUBLIC", label: "Public", hint: "Shown to everyone on the devices" },
  { value: "PRIVATE", label: "Private", hint: "Shown to one employee after they punch" },
];

/**
 * Form for sending a message. The kind switch decides which recipient fields show.
 * All state lives in useMessages; this component only renders and reports changes.
 */
export const MessageComposeModal: React.FC<MessageComposeModalProps> = ({
  open,
  onOpenChange,
  form,
  onFormChange,
  options,
  isLoadingOptions,
  employeePicker,
  onSubmit,
  isLoading,
}) => {
  // Switching kind drops the other kind's selections so nothing stale is sent.
  const setKind = (kind: MessageKind) =>
    onFormChange({
      ...form,
      kind,
      employeeId: "",
      employeeLabel: "",
      branchFilter: "",
      departmentFilter: "",
      designationFilter: "",
      branchIds: [],
      departmentIds: [],
      designationIds: [],
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dark={false} className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New Device Message</DialogTitle>
          <DialogDescription>
            The message is queued for every active device in the branches you target.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4 pt-2">
          <FormField label="Message type" required>
            <div className="grid grid-cols-2 gap-2">
              {KIND_OPTIONS.map((opt) => {
                const selected = form.kind === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setKind(opt.value)}
                    className={`text-left rounded-lg border px-3 py-2 transition-colors ${
                      selected
                        ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500/30"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`block text-xs font-bold ${
                        selected ? "text-blue-700" : "text-slate-800"
                      }`}
                    >
                      {opt.label}
                    </span>
                    <span className="block text-[11px] text-slate-500 mt-0.5">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
          </FormField>

          {isLoadingOptions || !options ? (
            <Skeleton className="h-32 w-full" />
          ) : form.kind === "PRIVATE" ? (
            <PrivateRecipientFields
              form={form}
              onChange={onFormChange}
              options={options}
              employeePicker={employeePicker}
            />
          ) : (
            <PublicTargetFields form={form} onChange={onFormChange} options={options} />
          )}

          <FormField
            label="Content"
            htmlFor="msg-content"
            required
            hint={`${form.content.length} / ${MAX_CONTENT_LENGTH} characters`}
          >
            <textarea
              id="msg-content"
              value={form.content}
              onChange={(e) => onFormChange({ ...form, content: e.target.value })}
              maxLength={MAX_CONTENT_LENGTH}
              rows={3}
              placeholder="e.g. Fire drill today at 4 PM. Assemble at the parking lot."
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1"
              required
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField
              label="Starts at"
              htmlFor="msg-starts-at"
              hint="Leave empty to start now."
            >
              <Input
                id="msg-starts-at"
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => onFormChange({ ...form, startsAt: e.target.value })}
              />
            </FormField>
            <FormField label="Duration (minutes)" htmlFor="msg-duration" required>
              <Input
                id="msg-duration"
                type="number"
                min={1}
                step={1}
                value={form.durationMinutes}
                onChange={(e) => onFormChange({ ...form, durationMinutes: e.target.value })}
                required
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="outline" size="sm" type="button" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" isLoading={isLoading}>
              Send Message
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
