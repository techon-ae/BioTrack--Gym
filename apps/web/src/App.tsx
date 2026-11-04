import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./features/auth/context/AuthContext";
import { ProtectedRoute } from "./features/auth/components/ProtectedRoute";
import { LoginPage } from "./features/auth/pages/LoginPage";
import { DashboardPage } from "./features/auth/pages/DashboardPage";
import { SuperAdminAuthProvider } from "./features/super-admin/context/SuperAdminAuthContext";
import { SuperAdminProtectedRoute } from "./features/super-admin/components/SuperAdminProtectedRoute";
import { SuperAdminLoginPage } from "./features/super-admin/pages/SuperAdminLoginPage";
import { SuperAdminDashboardPage } from "./features/super-admin/pages/SuperAdminDashboardPage";

import { Toaster } from "@biometric/ui";

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <SuperAdminAuthProvider>
        <AuthProvider>
          <Toaster richColors closeButton />
          <Routes>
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
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<DashboardPage />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </SuperAdminAuthProvider>
    </BrowserRouter>
  );
};

export default App;
