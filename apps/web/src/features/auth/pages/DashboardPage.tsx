import React, { useEffect, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { authApi } from "../services/auth.service";
import { Button, Card } from "@biometric/ui";
import type { HealthResponse } from "@biometric/shared";

export const DashboardPage: React.FC = () => {
  const { user, logout } = useAuth();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    authApi
      .checkHealth()
      .then(setHealth)
      .catch((err) => setHealthError(err.message || "Failed to reach API"));
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top Navigation */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between items-center h-16">
          <div className="flex items-center gap-3">
            <span className="font-bold text-lg text-indigo-600">
              Biometric Mphasis
            </span>
            <span className="bg-indigo-50 text-indigo-700 text-xs px-2.5 py-0.5 rounded-full font-medium">
              Attendance Portal
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right text-sm">
              <p className="font-semibold text-gray-900">{user?.name || user?.email}</p>
              <p className="text-xs text-gray-500 capitalize">{user?.role?.toLowerCase()}</p>
            </div>
            <Button variant="secondary" onClick={logout} className="text-xs py-1.5 px-3">
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Welcome back, {user?.name || "User"}
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Authentication successfully verified. You are connected to the Biometric portal.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* User Profile Card */}
          <Card>
            <h3 className="text-base font-semibold text-gray-900 mb-4">
              Authenticated Session
            </h3>
            <dl className="divide-y divide-gray-100 text-sm">
              <div className="py-2.5 flex justify-between">
                <dt className="text-gray-500">User ID</dt>
                <dd className="font-mono text-xs text-gray-900">{user?.id}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-gray-500">Email</dt>
                <dd className="font-medium text-gray-900">{user?.email}</dd>
              </div>
              <div className="py-2.5 flex justify-between">
                <dt className="text-gray-500">Role</dt>
                <dd className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-green-50 text-green-700">
                  {user?.role}
                </dd>
              </div>
            </dl>
          </Card>

          {/* Backend API Health Status */}
          <Card>
            <h3 className="text-base font-semibold text-gray-900 mb-4">
              Backend Status (NestJS)
            </h3>
            {health ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-green-500 animate-pulse"></span>
                  <span className="font-medium text-green-700 text-sm">
                    API is healthy & operational
                  </span>
                </div>
                <dl className="text-xs text-gray-500 space-y-1 bg-gray-50 p-3 rounded-lg">
                  <div>Service: {health.service}</div>
                  <div>Timestamp: {health.timestamp}</div>
                </dl>
              </div>
            ) : healthError ? (
              <div className="text-sm text-red-600 bg-red-50 p-3 rounded-lg border border-red-200">
                ⚠️ Backend connection warning: {healthError}
              </div>
            ) : (
              <p className="text-sm text-gray-400">Pinging backend health check...</p>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
};

