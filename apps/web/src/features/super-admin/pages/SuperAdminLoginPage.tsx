import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { Button } from "@biometric/ui";
import { emailProblem } from "@biometric/shared";
import { AUTH_BUTTON, AuthError, AuthHeading, AuthLayout } from "../../auth/components/AuthLayout";
import { LoginField } from "../../auth/components/LoginField";
import { useSuperAdminAuth } from "../context/SuperAdminAuthContext";
import { tr } from "@/i18n";

/** Super Admin sign-in, in the same frame as the client sign-in. */
export const SuperAdminLoginPage: React.FC = () => {
  const { isAuthenticated, isLoading, login, error, clearError } = useSuperAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [problems, setProblems] = useState<{ email?: string | null; password?: string | null }>({});
  const navigate = useNavigate();

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/super-admin" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    const found = { email: emailProblem(email), password: password ? null : tr("Password is required") };
    setProblems(found);
    if (found.email || found.password) return;
    setIsSubmitting(true);
    try {
      await login({ email, password });
      navigate("/super-admin");
    } catch {
      // Shown from the context.
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <AuthError message={error} />
      <AuthHeading title={tr("Super Admin")} description={tr("Manage companies and devices.")} />
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <LoginField
          id="super-admin-email"
          label={tr("Email")}
          icon={Mail}
          type="email"
          autoComplete="username"
          placeholder={tr("Enter your email")}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (problems.email) setProblems((p) => ({ ...p, email: emailProblem(e.target.value) }));
          }}
          onBlur={() => email && setProblems((p) => ({ ...p, email: emailProblem(email) }))}
          error={problems.email ? tr(problems.email) : undefined}
          required
        />
        <LoginField
          id="super-admin-password"
          label={tr("Password")}
          icon={Lock}
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder={tr("Enter your password")}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (problems.password) setProblems((p) => ({ ...p, password: null }));
          }}
          error={problems.password ?? undefined}
          required
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? tr("Hide password") : tr("Show password")}
              aria-pressed={showPassword}
              className="flex rounded-full p-1.5 text-ink-3 hover:bg-slate-100 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />
        <Button type="submit" variant="primary" isLoading={isSubmitting} className={`mt-2 ${AUTH_BUTTON}`}>
          {tr("Sign in")}
        </Button>
      </form>
      <p className="mt-6 text-center text-xs text-slate-600">
        {tr("Not a super admin?") + " "}
        <Link to="/login" className="font-semibold text-primary hover:underline">
          {tr("Company sign in")}
        </Link>
      </p>
    </AuthLayout>
  );
};
