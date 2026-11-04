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
    <div className="min-h-screen flex flex-col justify-center items-center py-12 px-4 sm:px-6 lg:px-8 bg-slate-50 font-sans">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-6">
        <div className="w-14 h-14 bg-gradient-to-tr from-blue-700 to-blue-500 rounded-2xl mx-auto flex items-center justify-center mb-4 shadow-lg shadow-blue-500/20">
          <svg
            className="w-8 h-8 text-white"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 004 11m0 0a8 8 0 0016 0"
            />
          </svg>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Biometric <span className="text-blue-600">Mphasis</span>
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Enterprise Workforce & Attendance Management • Bangalore & Abu Dhabi
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="shadow-md border-slate-200 p-7">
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
