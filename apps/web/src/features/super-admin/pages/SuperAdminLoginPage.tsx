import React, { useState } from "react";
import { Navigate, useNavigate, Link } from "react-router-dom";
import { useSuperAdminAuth } from "../context/SuperAdminAuthContext";
import { Button, Input, Card } from "@biometric/ui";
import { BrandLogo } from "@/components/BrandMark";

export const SuperAdminLoginPage: React.FC = () => {
  const { isAuthenticated, isLoading, login, error, clearError } = useSuperAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/super-admin" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setIsSubmitting(true);
    try {
      await login({ email, password });
      navigate("/super-admin");
    } catch {
      // Handled in context
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center py-12 px-4 sm:px-6 lg:px-8 bg-slate-950 text-slate-100">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-6">
        <BrandLogo dark className="mx-auto mb-4 h-16 w-auto" />
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-950/80 border border-blue-800/60 text-blue-400 text-xs font-semibold uppercase tracking-wider mb-2">
          Master Control Room
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Super Admin Console
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Master company provisioning & device management
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Card variant="dark" className="border-slate-800 shadow-2xl p-7">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-rose-950/60 border border-rose-800/80 text-rose-300 text-sm rounded-lg">
                {error}
              </div>
            )}

            <div>
              <Input
                dark
                label="Super Admin Email"
                type="email"
                placeholder="superadmin@mphasis.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <Input
                dark
                label="Password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              className="w-full mt-3 bg-blue-600 hover:bg-blue-500 text-white py-2.5 font-semibold"
            >
              Sign In to Super Admin
            </Button>
          </form>
        </Card>

        <p className="text-center text-xs text-slate-500 mt-6">
          Need regular client login?{" "}
          <Link to="/login" className="text-blue-400 hover:text-blue-300 font-medium transition-colors">
            Go to BioTrack Portal &rarr;
          </Link>
        </p>
      </div>
    </div>
  );
};
