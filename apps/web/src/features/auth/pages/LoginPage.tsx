import { BrandMark } from "@/components/BrandMark";
import React from "react";
import { Navigate, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { LoginForm } from "../components/LoginForm";
import { Card } from "@biometric/ui";

export const LoginPage: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center py-12 px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-[#e6e9ee] via-[#dfe3e8] to-[#d3d8e0] font-sans">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-6">
        <BrandMark className="mx-auto mb-4 h-16 w-16 drop-shadow-lg" />
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Tempo
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Biometric workforce attendance, in sync with every device
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="shadow-float border-white p-8 rounded-[32px]">
          <div className="mb-5 pb-3 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">Sign In to Your Workspace</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter your Corporate ID, username, and password
            </p>
          </div>
          <LoginForm onSuccess={() => navigate("/")} />
        </Card>

        {/* Super Admin Console Portal Switcher */}
        <div className="text-center mt-6 space-y-2">
          <p className="text-xs text-slate-400">
            Super Admin?{" "}
            <Link
              to="/super-admin/login"
              className="text-blue-600 hover:text-blue-700 font-semibold transition-colors"
            >
              Sign in to Super Admin &rarr;
            </Link>
          </p>
          <p className="text-[11px] text-slate-400">
            &copy; {new Date().getFullYear()} Biometric Mphasis Global. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
};
