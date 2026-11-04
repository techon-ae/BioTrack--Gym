import { Toaster as SonnerToaster, toast } from "sonner";
import React from "react";

export { toast };

export interface ToasterProps extends React.ComponentProps<typeof SonnerToaster> {}

export const Toaster: React.FC<ToasterProps> = ({ ...props }) => {
  return (
    <SonnerToaster
      position="top-right"
      toastOptions={{
        classNames: {
          toast:
            "rounded-xl border shadow-lg font-sans text-xs p-4 flex items-center gap-3",
          description: "text-slate-500",
          actionButton: "bg-blue-600 text-white font-semibold text-xs",
          cancelButton: "bg-slate-100 text-slate-700",
          success: "border-emerald-200 bg-emerald-50 text-emerald-900",
          error: "border-rose-200 bg-rose-50 text-rose-900",
          warning: "border-amber-200 bg-amber-50 text-amber-900",
          info: "border-blue-200 bg-blue-50 text-blue-900",
        },
      }}
      {...props}
    />
  );
};

