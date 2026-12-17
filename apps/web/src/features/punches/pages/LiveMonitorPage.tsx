import React from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/hooks/useAuth";
import { usePermissions } from "../../auth/hooks/usePermissions";
import { LiveMonitorView } from "../components/LiveMonitorView";
import { useLiveVisitors } from "../hooks/useLiveVisitors";

/** The reception TV screen. It is its own page (no menus), for people with the punches read right. */
export const LiveMonitorPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { can } = usePermissions(user, "live-monitor");
  const allowed = can("punches", "read");
  const live = useLiveVisitors(allowed, null);
  if (!allowed) return <Navigate to="/dashboard" replace />;
  return <LiveMonitorView visitors={live.visitors} isLoading={live.isLoading} onBack={() => navigate("/dashboard")} />;
};
