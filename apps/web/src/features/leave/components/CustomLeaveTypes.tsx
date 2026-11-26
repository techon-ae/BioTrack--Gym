import React, { useState } from "react";
import { Button, FormField, Input, Switch } from "@biometric/ui";
import { MAX_LEAVE_TYPE_LENGTH, leaveTypeNameProblem } from "@biometric/shared";
import { useLeaveMutations, useLeaveTypes } from "../hooks/useLeave";

/**
 * The company's own leave types, beside the built-in ones: add one, or switch one off so it can no
 * longer be picked. Names are not edited, because requests are saved under them.
 */
export const CustomLeaveTypes: React.FC = () => {
  const { custom } = useLeaveTypes();
  const { createType, setTypeActive } = useLeaveMutations();
  const [name, setName] = useState("");
  const problem = name.trim() ? leaveTypeNameProblem(name, custom.map((t) => t.name)) : null;
  const add = () => {
    if (name.trim() && !problem) createType.mutate(name.trim(), { onSuccess: () => setName("") });
  };

  return (
    <div className="mt-5 space-y-3 border-t border-slate-200 pt-4">
      <p className="text-sm font-semibold text-slate-900">Your own leave types</p>
      {custom.length > 0 && (
        <ul className="space-y-1.5">
          {custom.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <label htmlFor={`leave-type-${t.id}`} className={t.isActive ? "text-slate-900" : "text-slate-400"}>
                {t.name}
                {t.isActive ? "" : " (off)"}
              </label>
              <Switch
                id={`leave-type-${t.id}`}
                checked={t.isActive}
                disabled={setTypeActive.isPending}
                onCheckedChange={(isActive) => setTypeActive.mutate({ id: t.id, isActive })}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <FormField label="New leave type" htmlFor="new-leave-type" error={problem ?? undefined} hint="For example Hajj leave. Save its allowance after adding it.">
            <Input
              id="new-leave-type"
              value={name}
              maxLength={MAX_LEAVE_TYPE_LENGTH}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                // Enter adds the type instead of submitting the allowances form around it.
                if (e.key === "Enter") {
                  e.preventDefault();
                  add();
                }
              }}
            />
          </FormField>
        </div>
        <Button type="button" size="sm" variant="outline" className="mt-6" disabled={!name.trim() || Boolean(problem) || createType.isPending} onClick={add}>
          Add
        </Button>
      </div>
    </div>
  );
};
