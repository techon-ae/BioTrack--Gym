import React, { Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./features/auth/context/AuthContext";
import { ProtectedRoute } from "./features/auth/components/ProtectedRoute";
import { LoginPage } from "./features/auth/pages/LoginPage";
import { ForgotPasswordPage } from "./features/auth/pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./features/auth/pages/ResetPasswordPage";
import { SuperAdminAuthProvider } from "./features/super-admin/context/SuperAdminAuthContext";
import { SuperAdminProtectedRoute } from "./features/super-admin/components/SuperAdminProtectedRoute";
import { SuperAdminLoginPage } from "./features/super-admin/pages/SuperAdminLoginPage";

import { Toaster, useTimeFormat } from "@biometric/ui";
import { PageSkeleton } from "./features/dashboard/components/PageSkeleton";

// The two large dashboards load on demand, so the login screens stay light.
const DashboardPage = React.lazy(() =>
  import("./features/auth/pages/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);
const SuperAdminDashboardPage = React.lazy(() =>
  import("./features/super-admin/pages/SuperAdminDashboardPage").then((m) => ({
    default: m.SuperAdminDashboardPage,
  })),
);

const PageFallback = PageSkeleton;

export const App: React.FC = () => {
  // Times are formatted while drawing, so a changed 12 / 24 hour choice redraws the pages.
  const timeFormat = useTimeFormat();
  return (
    <BrowserRouter>
      <SuperAdminAuthProvider>
        <AuthProvider>
          <Toaster richColors closeButton />
          <Suspense fallback={<PageFallback />}>
            <Routes key={timeFormat}>
              {/* Super Admin Console Routes */}
              <Route path="/super-admin/login" element={<SuperAdminLoginPage />} />
              <Route
                path="/super-admin"
                element={
                  <SuperAdminProtectedRoute>
                    <SuperAdminDashboardPage />
                  </SuperAdminProtectedRoute>
                }
              />

              {/* Client Biometric Portal Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                {/* One URL per page: /employees, /devices, /punches, ... (the tab id is the path) */}
                <Route path="/:tab" element={<DashboardPage />} />
                {/* A page with its own tabs: /settings/users, /employees/<id>, ... */}
                <Route path="/:tab/:sub" element={<DashboardPage />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </SuperAdminAuthProvider>
    </BrowserRouter>
  );
};

export default App;
