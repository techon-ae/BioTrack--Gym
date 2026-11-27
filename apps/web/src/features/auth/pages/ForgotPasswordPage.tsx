import React, { useState } from "react";
import { Mail, MailCheck } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, Skeleton } from "@biometric/ui";
import { emailProblem } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { AUTH_BUTTON, AuthHeading, AuthLayout } from "../components/AuthLayout";
import { LoginField } from "../components/LoginField";
import { passwordApi } from "../services/password.service";

/** Asks for a reset link by email, or says who can help when the server cannot send email. */
export const ForgotPasswordPage: React.FC = () => {
  const [identifier, setIdentifier] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const availability = useQuery({ queryKey: ["password-reset", "available"], queryFn: passwordApi.availability });
  const request = useMutation({
    mutationFn: () => passwordApi.requestLink(identifier.trim()),
  });

  return (
    <AuthLayout backToSignIn>
      <AuthHeading title="Forgot your password?" description="We email you a link to choose a new one." />
      {availability.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : availability.data && !availability.data.emailAvailable ? (
        <p className="rounded-3xl bg-white px-5 py-4 text-center text-sm text-slate-600 shadow-card">
          Reset by email is not set up here. Ask your company administrator to set a new password for you.
        </p>
      ) : request.data ? (
        <div className="flex items-start gap-3 rounded-3xl bg-white px-5 py-4 shadow-card" role="status">
          <MailCheck className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <p className="text-sm text-slate-600">{request.data.message} It works for 30 minutes.</p>
        </div>
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const found = emailProblem(identifier);
            setProblem(found);
            if (!found) request.mutate();
          }}
        >
          <LoginField
            id="forgot-identifier"
            label="Email"
            icon={Mail}
            type="email"
            autoComplete="username"
            placeholder="Enter your email"
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
              if (problem) setProblem(emailProblem(e.target.value));
            }}
            onBlur={() => identifier && setProblem(emailProblem(identifier))}
            error={problem ?? undefined}
            required
          />
          {request.isError && (
            <p role="alert" className="pl-4 text-xs font-medium text-rose-600">
              {errorMessage(request.error, "Could not send the link.")}
            </p>
          )}
          <Button type="submit" variant="primary" className={AUTH_BUTTON} isLoading={request.isPending}>
            Email me a link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
};
