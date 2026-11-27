import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Button, Skeleton } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { AuthCard } from "../components/AuthCard";
import { EMPTY_NEW_PASSWORD, NewPasswordFields, newPasswordReady } from "../components/NewPasswordFields";
import { passwordApi } from "../services/password.service";

/** Opened from the emailed link (`/reset-password#token=...`): choose the new password. */
export const ResetPasswordPage: React.FC = () => {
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
    <AuthCard title="Choose a new password" description={link.data ? `For the account "${link.data.username}".` : "Reset your password."}>
      {save.data ? (
        <div className="space-y-4" role="status">
          <p className="flex items-start gap-3 text-sm text-ink-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            {save.data.message}
          </p>
          <Link to="/login" className="block">
            <Button type="button" variant="primary" className="w-full">
              Sign in
            </Button>
          </Link>
        </div>
      ) : token && link.isLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : !link.data ? (
        <p role="alert" className="text-sm text-ink-2">
          {token ? errorMessage(link.error, "This link does not work.") : "This link is not complete."}{" "}
          <Link to="/forgot-password" className="font-semibold text-primary">
            Ask for a new link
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
          <NewPasswordFields value={next} onChange={setNext} level={link.data.level} username={link.data.username} />
          {save.isError && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {errorMessage(save.error, "Could not change the password.")}
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            isLoading={save.isPending}
            disabled={!newPasswordReady(next, link.data.level, link.data.username)}
          >
            Save new password
          </Button>
        </form>
      )}
    </AuthCard>
  );
};
