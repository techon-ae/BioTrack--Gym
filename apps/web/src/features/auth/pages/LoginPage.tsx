import React from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { AuthLayout } from "../components/AuthLayout";
import { LoginForm } from "../components/LoginForm";
import { tr } from "@/i18n";

export const LoginPage: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const navigate = useNavigate();

  if (!isLoading && isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return (
    <AuthLayout>
      {/* Read by screen readers; the logo and the button say it for everyone else. */}
      <h1 className="sr-only">{tr("Sign in to BioTrack Gym")}</h1>
      <LoginForm onSuccess={() => navigate("/")} />
    </AuthLayout>
  );
};
