import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { Button } from "@biometric/ui";
import { emailProblem, loginSchema, type CompanyChoice, type LoginInput } from "@biometric/shared";
import { useAuth } from "../hooks/useAuth";
import { useT } from "@/i18n";
import { AUTH_BUTTON, AuthError } from "./AuthLayout";
import { CompanyPicker } from "./CompanyPicker";
import { LoginField } from "./LoginField";
import { TwoStepCodeForm } from "./TwoStepCodeForm";
import { tr } from "@/i18n";

interface LoginFormProps {
  onSuccess?: () => void;
}

/**
 * Signs in with email and password. When they fit accounts in several companies, the person picks one.
 */
export const LoginForm: React.FC<LoginFormProps> = ({ onSuccess }) => {
  const t = useT();
  const { login, verifyCode, isSigningIn, error, clearError } = useAuth();
  const [ticket, setTicket] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [companies, setCompanies] = useState<CompanyChoice[] | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const setError = (field: "identifier" | "password", problem: string | null) =>
    setValidationErrors((errors) => ({ ...errors, [field]: problem ?? "" }));

  const send = async (credentials: LoginInput) => {
    try {
      const next = await login(credentials);
      if (!next) onSuccess?.();
      else if ("ticket" in next) setTicket(next.ticket);
      else setCompanies(next.companies);
    } catch {
      // Shown from the context.
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setValidationErrors({});

    const result = loginSchema.safeParse({ identifier: identifier.trim(), password, rememberMe: false });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        // The first problem of each box.
        if (issue.path[0]) fieldErrors[issue.path[0] as string] ??= issue.message;
      }
      setValidationErrors(fieldErrors);
      return;
    }
    await send(result.data);
  };

  if (ticket) {
    return (
      <>
        <AuthError message={error} />
        <TwoStepCodeForm
          disabled={isSigningIn}
          onSubmit={(code) => {
            clearError();
            verifyCode(ticket, code).then(
              () => onSuccess?.(),
              () => undefined // Shown from the context.
            );
          }}
          onBack={() => {
            clearError();
            setTicket(null);
            setCompanies(null);
            setPassword("");
          }}
        />
      </>
    );
  }

  if (companies) {
    return (
      <>
        <AuthError message={error} />
        <CompanyPicker
          companies={companies}
          disabled={isSigningIn}
          onPick={(companyId) => {
            clearError();
            void send({ companyId, identifier: identifier.trim(), password, rememberMe: false });
          }}
          onBack={() => {
            clearError();
            setCompanies(null);
            setPassword("");
          }}
        />
      </>
    );
  }

  return (
    <>
      <AuthError message={error} />
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <LoginField
          id="login-identifier"
          label={t("Email")}
          icon={Mail}
          type="email"
          autoComplete="username"
          placeholder={t("Enter your email")}
          value={identifier}
          onChange={(e) => {
            setIdentifier(e.target.value);
            // A shown problem goes as soon as the text is fine again.
            if (validationErrors.identifier) setError("identifier", emailProblem(e.target.value));
          }}
          // Checked on leaving the box, once something was typed.
          onBlur={() => identifier && setError("identifier", emailProblem(identifier))}
          error={validationErrors.identifier && t(validationErrors.identifier)}
          disabled={isSigningIn}
          required
        />

        <LoginField
          id="login-password"
          label={t("Password")}
          icon={Lock}
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder={t("Enter your password")}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (validationErrors.password) setError("password", null);
          }}
          error={validationErrors.password && t(validationErrors.password)}
          disabled={isSigningIn}
          required
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={t(showPassword ? "Hide password" : "Show password")}
              aria-pressed={showPassword}
              className="flex rounded-full p-1.5 text-ink-3 hover:bg-slate-100 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
            </button>
          }
        />

        <div className="flex justify-end pe-4">
          <Link to="/forgot-password" className="text-xs font-semibold text-primary hover:underline">
            {t("Forgot password?")}
          </Link>
        </div>

        <Button type="submit" variant="primary" isLoading={isSigningIn} className={AUTH_BUTTON}>
          {t("Sign in")}
        </Button>
      </form>
    </>
  );
};
