import React, { useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { Button, Input } from "@biometric/ui";
import { loginSchema } from "@biometric/shared";

interface LoginFormProps {
  onSuccess?: () => void;
  onSwitchToRegister?: () => void;
}

export const LoginForm: React.FC<LoginFormProps> = ({
  onSuccess,
  onSwitchToRegister,
}) => {
  const { login, isLoading, error, clearError } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setValidationErrors({});

    const result = loginSchema.safeParse({ email, password });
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
      if (onSuccess) onSuccess();
    } catch {
      // error handled in context
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {error}
        </div>
      )}

      <Input
        label="Email Address"
        type="email"
        placeholder="user@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={validationErrors.email}
        disabled={isLoading}
        required
      />

      <Input
        label="Password"
        type="password"
        placeholder="••••••••"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={validationErrors.password}
        disabled={isLoading}
        required
      />

      <Button
        type="submit"
        variant="primary"
        isLoading={isLoading}
        className="w-full mt-2"
      >
        Sign In
      </Button>

      {onSwitchToRegister && (
        <p className="text-center text-sm text-gray-500 mt-4">
          Don't have an account?{" "}
          <button
            type="button"
            onClick={onSwitchToRegister}
            className="text-indigo-600 hover:text-indigo-800 font-medium"
          >
            Create one
          </button>
        </p>
      )}
    </form>
  );
};

