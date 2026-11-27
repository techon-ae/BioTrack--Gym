import React, { useState } from "react";
import { MailCheck } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, Input, Skeleton } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { AuthCard } from "../components/AuthCard";
import { passwordApi } from "../services/password.service";

/** Asks for a reset link by email, or says who can help when the server cannot send email. */
export const ForgotPasswordPage: React.FC = () => {
  const [corporateId, setCorporateId] = useState(() => localStorage.getItem("biometric_corporate_id") ?? "");
  const [identifier, setIdentifier] = useState("");
  const availability = useQuery({ queryKey: ["password-reset", "available"], queryFn: passwordApi.availability });
  const request = useMutation({ mutationFn: () => passwordApi.requestLink(corporateId.trim(), identifier.trim()) });

  return (
    <AuthCard title="Forgot your password?" description="We email you a link to choose a new one.">
      {availability.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : availability.data && !availability.data.emailAvailable ? (
        <p className="text-sm text-ink-2">
          Reset by email is not set up here. Ask your company administrator to set a new password for you.
        </p>
      ) : request.data ? (
        <div className="flex items-start gap-3" role="status">
          <MailCheck className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <p className="text-sm text-ink-2">{request.data.message} It works for 30 minutes.</p>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            request.mutate();
          }}
        >
          <Input id="forgot-corporate" label="Corporate ID / Company Code" value={corporateId} onChange={(e) => setCorporateId(e.target.value)} required />
          <Input id="forgot-identifier" label="Username or Email" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
          {request.isError && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {errorMessage(request.error, "Could not send the link.")}
            </p>
          )}
          <Button type="submit" variant="primary" className="w-full" isLoading={request.isPending}>
            Email me a link
          </Button>
        </form>
      )}
    </AuthCard>
  );
};
