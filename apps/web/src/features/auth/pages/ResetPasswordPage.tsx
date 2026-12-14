import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, Skeleton } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { AUTH_BUTTON, AuthHeading, AuthLayout } from "../components/AuthLayout";
import { EMPTY_NEW_PASSWORD, NewPasswordFields, newPasswordReady } from "../components/NewPasswordFields";
import { passwordApi } from "../services/password.service";
import { useT } from "@/i18n";

/** Opened from the emailed link (`/reset-password#token=...`): choose the new password. */
export const ResetPasswordPage: React.FC = () => {
  const t = useT();
  const token = new URLSearchParams(useLocation().hash.slice(1)).get("token") ?? "";
  const [next, setNext] = useState(EMPTY_NEW_PASSWORD);
  const link = useQuery({
    queryKey: ["password-reset", "link", token],
    queryFn: () => passwordApi.checkLink(token),
    enabled: token !== "",
    retry: false,
    staleTime: Infinity,
  });
  const save = useMutation({ mutationFn: () => passwordApi.resetWithLink(token, next.password) });

  return (
    <AuthLayout backToSignIn>
      <AuthHeading title={t("Choose a new password")} description={link.data ? t("For {email}.", { email: link.data.email }) : t("Reset your password.")} />
      {save.data ? (
        <div className="space-y-4" role="status">
          <p className="flex items-start gap-3 text-sm text-ink-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            {save.data.message}
          </p>
          <Link to="/login" className="block">
            <Button type="button" variant="primary" className={AUTH_BUTTON}>
              {t("Sign in")}
            </Button>
          </Link>
        </div>
      ) : token && link.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : !link.data ? (
        <p role="alert" className="rounded-3xl bg-white px-5 py-4 text-center text-sm text-slate-600 shadow-card">
          {token ? errorMessage(link.error, t("This link does not work.")) : t("This link is not complete.")}{" "}
          <Link to="/forgot-password" className="font-semibold text-primary">
            {t("Ask for a new link")}
          </Link>
        </p>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <NewPasswordFields value={next} onChange={setNext} signIn />
          {save.isError && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {errorMessage(save.error, t("Could not change the password."))}
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            className={AUTH_BUTTON}
            isLoading={save.isPending}
            disabled={!newPasswordReady(next)}
          >
            {t("Save new password")}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
};
