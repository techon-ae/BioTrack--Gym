import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { Button, FormDialog, Input, Skeleton, toast } from "@biometric/ui";
import type { TwoStepSetup } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { twoStepApi } from "../services/two-step.service";

const KEY = ["auth", "two-step"] as const;

/** "ABCD EFGH ..." is easier to type into a phone than one long run of letters. */
const grouped = (secret: string) => secret.replace(/(.{4})/g, "$1 ").trim();

/** The signed-in person turns two-step sign-in on (scan, confirm, keep recovery codes) or off. */
export const TwoStepDialog: React.FC<{ open: boolean; onOpenChange: (open: boolean) => void }> = ({ open, onOpenChange }) => {
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: KEY, queryFn: twoStepApi.status, enabled: open });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<TwoStepSetup | null>(null);
  const [recovery, setRecovery] = useState<string[] | null>(null);

  useEffect(() => {
    setPassword("");
    setCode("");
    setSetup(null);
    setRecovery(null);
  }, [open]);

  const failed = (fallback: string) => (err: unknown) => toast.error(errorMessage(err, fallback));
  const start = useMutation({
    mutationFn: () => twoStepApi.setup(password),
    onSuccess: (data) => {
      setSetup(data);
      setPassword("");
    },
    onError: failed("Could not start two-step sign-in."),
  });
  const confirm = useMutation({
    mutationFn: () => twoStepApi.confirm(code),
    onSuccess: (data) => {
      setRecovery(data.recoveryCodes);
      void queryClient.invalidateQueries({ queryKey: KEY });
    },
    onError: failed("Could not check the code."),
  });
  const disable = useMutation({
    mutationFn: () => twoStepApi.disable(password),
    onSuccess: (data) => {
      toast.success(data.message);
      void queryClient.invalidateQueries({ queryKey: KEY });
      onOpenChange(false);
    },
    onError: failed("Could not turn it off."),
  });

  const on = status.data?.enabled ?? false;
  const step = recovery ? "codes" : setup ? "scan" : on ? "off" : "start";
  const submitLabel = { start: "Continue", scan: "Turn on", codes: "I saved the codes", off: "Turn off" }[step];

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      title="Two-step sign-in"
      description={
        step === "codes"
          ? "It is on. Keep these codes somewhere safe: each one signs you in once if you lose your phone. They are shown only now."
          : step === "scan"
            ? "Scan this with Google Authenticator, Microsoft Authenticator or a similar app, then type the code it shows."
            : step === "off"
              ? `It is on. Signing in asks for a code from your app. Recovery codes left: ${status.data?.recoveryCodesLeft ?? 0}.`
              : "Besides your password, signing in asks for a code from an app on your phone."
      }
      onSubmit={(e) => {
        e.preventDefault();
        if (step === "start") start.mutate();
        else if (step === "scan") confirm.mutate();
        else if (step === "off") disable.mutate();
        else onOpenChange(false);
      }}
      submitLabel={submitLabel}
      loadingLabel="Please wait..."
      isLoading={start.isPending || confirm.isPending || disable.isPending}
      submitDisabled={status.isLoading || (step === "scan" ? code.trim().length < 6 : step !== "codes" && !password)}
    >
      {status.isLoading ? (
        <Skeleton className="h-20 rounded-xl" />
      ) : step === "codes" ? (
        <div className="space-y-3">
          <ul className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-4 text-center font-mono text-sm text-ink">
            {recovery!.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void navigator.clipboard
                .writeText(recovery!.join("\n"))
                .then(() => toast.success("Codes copied."))
                .catch(() => toast.error("Could not copy. Write the codes down."));
            }}
          >
            Copy codes
          </Button>
        </div>
      ) : step === "scan" ? (
        <div className="space-y-4">
          <div className="flex justify-center rounded-xl border border-line bg-white p-4">
            <QRCodeSVG value={setup!.otpauthUrl} size={176} title="QR code for your authenticator app" />
          </div>
          <p className="text-center text-xs text-ink-2">
            Cannot scan? Type this key into the app:
            <span className="mt-1 block select-all font-mono text-sm text-ink">{grouped(setup!.secret)}</span>
          </p>
          <Input
            id="two-step-confirm"
            label="Code from the app"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            maxLength={8}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        </div>
      ) : (
        <Input
          id="two-step-password"
          label="Your password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      )}
    </FormDialog>
  );
};
