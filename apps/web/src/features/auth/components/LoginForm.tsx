import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { Button, Input } from "@biometric/ui";
import { loginSchema } from "@biometric/shared";

interface LoginFormProps {
  onSuccess?: () => void;
}

export const LoginForm: React.FC<LoginFormProps> = ({ onSuccess }) => {
  const { login, isLoading, error, clearError } = useAuth();

  const [corporateId, setCorporateId] = useState("");
  const [rememberCorporateId, setRememberCorporateId] = useState(true);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Auto-detect corporate ID from subdomain or localStorage on mount
  useEffect(() => {
    // 1. Try subdomain detection: e.g. "mphasis.biometric.com"
    const hostname = window.location.hostname;
    const parts = hostname.split(".");
    if (parts.length > 2 && parts[0] !== "www" && parts[0] !== "app") {
      setCorporateId(parts[0].toLowerCase());
      return;
    }

    // 2. Fallback to saved corporate ID in localStorage
    const savedCorporateId = localStorage.getItem("biometric_corporate_id");
    if (savedCorporateId) {
      setCorporateId(savedCorporateId);
    } else {
      // Default convenience for demo
      setCorporateId("mphasis-demo");
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setValidationErrors({});

    const result = loginSchema.safeParse({
      corporateId: corporateId.trim(),
      identifier: identifier.trim(),
      password,
      rememberMe,
    });

    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        if (issue.path[0]) {
          fieldErrors[issue.path[0] as string] = issue.message;
        }
      }
      setValidationErrors(fieldErrors);
      return;
    }

    try {
      await login(result.data);

      // Save or clear remembered Corporate ID
      if (rememberCorporateId && corporateId.trim()) {
        localStorage.setItem("biometric_corporate_id", corporateId.trim().toLowerCase());
      } else {
        localStorage.removeItem("biometric_corporate_id");
      }

      if (onSuccess) onSuccess();
    } catch {
      // error handled in AuthContext
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg flex items-start gap-2">
          <svg className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>{error}</span>
        </div>
      )}

      {/* 1. Corporate ID (Company Code) */}
      <div>
        <Input
          label="Corporate ID / Company Code"
          type="text"
          placeholder="e.g. mphasis-demo"
          value={corporateId}
          onChange={(e) => setCorporateId(e.target.value)}
          error={validationErrors.corporateId}
          disabled={isLoading}
          className="font-mono text-sm"
        />
        <div className="flex items-center justify-between mt-1.5 px-0.5">
          <label className="flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberCorporateId}
              onChange={(e) => setRememberCorporateId(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
            />
            Remember Corporate ID
          </label>
        </div>
      </div>

      {/* 2. Username or Email */}
      <div>
        <Input
          label="Username or Email"
          type="text"
          placeholder="e.g. admin or employee@mphasis.com"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          error={validationErrors.identifier}
          disabled={isLoading}
          required
        />
      </div>

      {/* 3. Password with Show/Hide toggle */}
      <div className="relative">
        <Input
          label="Password"
          type={showPassword ? "text" : "password"}
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={validationErrors.password}
          disabled={isLoading}
          required
        />
        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          className="absolute right-3 top-8 text-xs text-slate-400 hover:text-slate-600 select-none"
        >
          {showPassword ? "Hide" : "Show"}
        </button>
      </div>

      {/* 4. Remember Me checkbox */}
      <div className="flex items-center justify-between pt-1">
        <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4"
          />
          Remember me for 30 days
        </label>
        <Link to="/forgot-password" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
          Forgot password?
        </Link>
      </div>

      {/* Submit */}
      <Button
        type="submit"
        variant="primary"
        isLoading={isLoading}
        className="w-full mt-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 shadow-md shadow-blue-500/10"
      >
        Sign In to Portal
      </Button>
    </form>
  );
};
