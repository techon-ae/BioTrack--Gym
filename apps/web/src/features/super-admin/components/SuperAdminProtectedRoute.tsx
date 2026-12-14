import React from "react";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useSuperAdminAuth } from "../context/SuperAdminAuthContext";
import { tr } from "@/i18n";

export const SuperAdminProtectedRoute: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isAuthenticated, isLoading } = useSuperAdminAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-3 bg-page text-ink" role="status">
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <span className="text-sm font-medium">{tr("Checking your sign-in...")}</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/super-admin/login" replace />;
  }

  return <>{children}</>;
};
