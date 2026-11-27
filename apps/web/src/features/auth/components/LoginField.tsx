import React from "react";
import { FormField, Input, type InputProps } from "@biometric/ui";

interface LoginFieldProps extends Omit<InputProps, "label" | "error" | "id"> {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  error?: string;
  hint?: string;
  /** A control at the right end of the box, such as "show password". */
  trailing?: React.ReactNode;
}

/**
 * A sign-in box in the app's own style: a white pill with a soft shadow and the icon in a round chip,
 * which fills with the accent while typing.
 */
export const LoginField: React.FC<LoginFieldProps> = ({ id, label, icon: Icon, error, hint, trailing, className = "", ...props }) => (
  <FormField label={label} htmlFor={id} error={error} hint={hint} className="[&>label]:pl-4 [&>label]:text-slate-600 [&>p]:pl-4">
    <div className="group relative">
      <span className="pointer-events-none absolute left-1.5 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-primary-soft text-primary transition-colors group-focus-within:bg-primary group-focus-within:text-white">
        <Icon className="h-4 w-4" />
      </span>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        className={[
          "h-12 rounded-full pl-14 shadow-card",
          // Keep a browser-filled box white: its usual blue hides the icon's circle.
          "autofill:shadow-[inset_0_0_0_1000px_#fff] autofill:[-webkit-text-fill-color:#111827]",
          error ? "border-rose-400" : "border-white focus:border-primary",
          trailing ? "pr-12" : "",
          className,
        ].join(" ")}
        {...props}
      />
      {trailing && <div className="absolute right-3 top-1/2 -translate-y-1/2">{trailing}</div>}
    </div>
  </FormField>
);
