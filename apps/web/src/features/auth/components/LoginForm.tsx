import React, { useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { Button } from "@biometric/ui";
import { emailProblem, loginSchema, type CompanyChoice, type LoginInput } from "@biometric/shared";
import { useAuth } from "../hooks/useAuth";
import { AUTH_BUTTON } from "./AuthLayout";
import { CompanyPicker } from "./CompanyPicker";
import { LoginField } from "./LoginField";

interface LoginFormProps {
  onSuccess?: () => void;
}

/**
 * Signs in with email and password. When they fit accounts in several companies, the person picks one.
 */
export const LoginForm: React.FC<LoginFormProps> = ({ onSuccess }) => {
  const { login, isLoading, error, clearError } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [companies, setCompanies] = useState<CompanyChoice[] | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const setError = (field: "identifier" | "password", problem: string | null) =>
    setValidationErrors((errors) => ({ ...errors, [field]: problem ?? "" }));

  const send = async (credentials: LoginInput) => {
    try {
      const choices = await login(credentials);
      if (choices) setCompanies(choices);
      else onSuccess?.();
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

  const errorBox = error && (
    <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
      <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
      <span>{error}</span>
    </div>
  );

  if (companies) {
    return (
      <div className="space-y-4">
        {errorBox}
        <CompanyPicker
          companies={companies}
          disabled={isLoading}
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
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {errorBox}

      <LoginField
        id="login-identifier"
        label="Email"
        icon={Mail}
        type="email"
        autoComplete="username"
        placeholder="Enter your email"
        value={identifier}
        onChange={(e) => {
          setIdentifier(e.target.value);
          // A shown problem goes as soon as the text is fine again.
          if (validationErrors.identifier) setError("identifier", emailProblem(e.target.value));
        }}
        // Checked on leaving the box, once something was typed.
        onBlur={() => identifier && setError("identifier", emailProblem(identifier))}
        error={validationErrors.identifier}
        disabled={isLoading}
        required
      />

      <LoginField
        id="login-password"
        label="Password"
        icon={Lock}
        type={showPassword ? "text" : "password"}
        autoComplete="current-password"
        placeholder="Enter your password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          if (validationErrors.password) setError("password", null);
        }}
        error={validationErrors.password}
        disabled={isLoading}
        required
        trailing={
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="flex rounded-full p-1.5 text-ink-3 hover:bg-slate-100 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            {showPassword ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
          </button>
        }
      />

      <div className="flex justify-end pr-4">
        <Link to="/forgot-password" className="text-xs font-semibold text-primary hover:underline">
          Forgot password?
        </Link>
      </div>

      <Button type="submit" variant="primary" isLoading={isLoading} className={AUTH_BUTTON}>
        Sign in
      </Button>
    </form>
  );
};
