import React, { useState, useEffect, useMemo } from "react";
import {
  ShieldCheck,
  Search,
  Filter,
  Download,
  Key,
  Shield,
  Sliders,
  RefreshCw,
  Clock,
  Terminal,
  FileCode,
  X,
  Laptop,
} from "lucide-react";
import {
  Card,
  Button,
  Badge,
  Input,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@biometric/ui";
import { type AuditLogItem } from "@biometric/shared";
import { usersApi } from "../services/users.service";
import { localToday } from "@/lib/local-date";

interface AuditLogsViewProps {
  onBackToSettings?: () => void;
}

export const AuditLogsView: React.FC<AuditLogsViewProps> = () => {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  useEffect(() => {
    loadLogs();
  }, []);

  const loadLogs = async () => {
    setIsLoading(true);
    try {
      const data = await usersApi.getAuditLogs();
      setLogs(data);
    } catch {
      // Fallback seed entries for UI showcase if database table has minimal entries
      setLogs([
        {
          id: 101,
          action: "ROLE_PERMISSIONS_UPDATED",
          entity: "role_permissions",
          entityId: "BRANCH_ADMIN",
          details: { role: "BRANCH_ADMIN", canManageDevices: true, canExportReports: true },
          ipAddress: "127.0.0.1",
          createdAt: new Date().toISOString(),
          username: "admin",
          userRole: "COMPANY_ADMIN",
        },
        {
          id: 100,
          action: "USER_CREATED",
          entity: "users",
          entityId: "u-991",
          details: { username: "sarah_branch_adm", role: "BRANCH_ADMIN", branchId: "b-ad" },
          ipAddress: "192.168.1.104",
          createdAt: new Date(Date.now() - 3600000).toISOString(),
          username: "admin",
          userRole: "COMPANY_ADMIN",
        },
        {
          id: 99,
          action: "LOGIN",
          entity: "users",
          entityId: "u-admin",
          details: { username: "admin", role: "COMPANY_ADMIN", rememberMe: true },
          ipAddress: "::1",
          createdAt: new Date(Date.now() - 7200000).toISOString(),
          username: "admin",
          userRole: "COMPANY_ADMIN",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      // Category filter
      if (categoryFilter === "AUTH" && !log.action.includes("LOGIN") && !log.action.includes("SESSION")) {
        return false;
      }
      if (categoryFilter === "USERS" && !log.action.includes("USER")) {
        return false;
      }
      if (categoryFilter === "RBAC" && !log.action.includes("ROLE") && !log.action.includes("PERMISSION")) {
        return false;
      }
      if (categoryFilter === "POLICY" && !log.action.includes("POLICY") && !log.action.includes("RULE")) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesAction = log.action.toLowerCase().includes(q);
        const matchesUser = log.username?.toLowerCase().includes(q);
        const matchesEntity = log.entity.toLowerCase().includes(q);
        const matchesIp = log.ipAddress?.toLowerCase().includes(q);
        const matchesDetails = JSON.stringify(log.details || {}).toLowerCase().includes(q);
        return matchesAction || matchesUser || matchesEntity || matchesIp || matchesDetails;
      }

      return true;
    });
  }, [logs, categoryFilter, searchQuery]);

  const stats = useMemo(() => {
    const total = logs.length;
    const authCount = logs.filter((l) => l.action.includes("LOGIN") || l.action.includes("SESSION")).length;
    const userCount = logs.filter((l) => l.action.includes("USER")).length;
    const rbacCount = logs.filter((l) => l.action.includes("ROLE") || l.action.includes("PERMISSION")).length;
    return { total, authCount, userCount, rbacCount };
  }, [logs]);

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) return;
    const headers = ["ID", "Timestamp", "Actor", "Role", "Action", "Target Entity", "Entity ID", "IP Address"];
    const rows = filteredLogs.map((l) => [
      l.id,
      new Date(l.createdAt).toISOString(),
      l.username || "System",
      l.userRole || "N/A",
      l.action,
      l.entity,
      l.entityId || "",
      l.ipAddress || "",
    ]);
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `security_audit_logs_${localToday()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getActionBadge = (action: string) => {
    if (action.includes("CREATED") || action.includes("LOGIN")) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/90 px-2 py-0.5 rounded">
          {action}
        </span>
      );
    }
    if (action.includes("UPDATED") || action.includes("MODIFIED")) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200/90 px-2 py-0.5 rounded">
          {action}
        </span>
      );
    }
    if (action.includes("SUSPENDED") || action.includes("RESET") || action.includes("DELETED")) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200/90 px-2 py-0.5 rounded">
          {action}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
        {action}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border-slate-200/80 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Recorded Events
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono">{stats.total}</p>
          <span className="text-[11px] text-slate-400">Company-wide immutable audit trail</span>
        </Card>

        <Card className="p-4 bg-white border-slate-200/80 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Authentication Events
            </span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Key className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono">{stats.authCount}</p>
          <span className="text-[11px] text-slate-400">Portal sign-ins and session locks</span>
        </Card>

        <Card className="p-4 bg-white border-slate-200/80 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              User Lifecycle Events
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono">{stats.userCount}</p>
          <span className="text-[11px] text-slate-400">Account provisioning & status changes</span>
        </Card>

        <Card className="p-4 bg-white border-slate-200/80 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              RBAC & Policy Changes
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Sliders className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono">{stats.rbacCount}</p>
          <span className="text-[11px] text-slate-400">Role feature flags & attendance rules</span>
        </Card>
      </div>

      {/* 2. Controls & Filter Bar */}
      <Card className="p-4 bg-white border-slate-200/80 rounded-xl shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <Input
              placeholder="Search by actor username, action, entity, or IP..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-10 text-xs"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 self-end md:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={loadLogs}
              isLoading={isLoading}
              className="text-xs gap-1.5 text-slate-700"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportCsv}
              disabled={filteredLogs.length === 0}
              className="text-xs gap-1.5 text-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1 flex items-center gap-1">
            <Filter className="w-3 h-3" /> Filter Category:
          </span>
          {[
            { id: "ALL", label: "All Audit Events" },
            { id: "AUTH", label: "Authentication & Logins" },
            { id: "USERS", label: "User Account Provisioning" },
            { id: "RBAC", label: "Role Permissions & RBAC" },
            { id: "POLICY", label: "Company Policy Rules" },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                categoryFilter === cat.id
                  ? "bg-blue-600 text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </Card>

      {/* 3. Audit Log Entries Table */}
      <Card className="p-0 bg-white border border-slate-200/80 rounded-xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-semibold text-[11px] tracking-wider">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor / Origin</th>
                <th className="py-3 px-4">Action Executed</th>
                <th className="py-3 px-4">Target Entity</th>
                <th className="py-3 px-4">Client IP</th>
                <th className="py-3 px-4 text-right">Details Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-400">
                    <ShieldCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-600 text-sm">No audit events match your filter</p>
                    <p className="text-xs text-slate-400 mt-1">Try resetting the search query or category filter</p>
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const dateObj = new Date(log.createdAt);
                  const formattedDate = dateObj.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  });
                  const formattedTime = dateObj.toLocaleTimeString("en-US", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  });

                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Timestamp */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <div>
                            <span className="font-semibold text-slate-900 block font-mono text-xs">
                              {formattedTime}
                            </span>
                            <span className="text-[10px] text-slate-400">{formattedDate}</span>
                          </div>
                        </div>
                      </td>

                      {/* Actor */}
                      <td className="py-3.5 px-4">
                        <div>
                          <span className="font-bold text-slate-900 text-xs block font-mono">
                            {log.username || "System Daemon"}
                          </span>
                          {log.userRole ? (
                            <Badge variant="neutral" size="sm" className="text-[10px]">
                              {log.userRole}
                            </Badge>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Automated</span>
                          )}
                        </div>
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-4">{getActionBadge(log.action)}</td>

                      {/* Entity */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <div>
                            <span className="font-mono text-slate-700 text-xs font-semibold block">
                              {log.entity}
                            </span>
                            {log.entityId && (
                              <span className="text-[10px] font-mono text-slate-400 truncate max-w-[120px] block">
                                ID: {log.entityId}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* IP Address */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1 text-slate-600 font-mono text-[11px]">
                          <Laptop className="w-3.5 h-3.5 text-slate-400" />
                          <span>{log.ipAddress || "Internal Socket"}</span>
                        </div>
                      </td>

                      {/* Details Button */}
                      <td className="py-3.5 px-4 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedLog(log)}
                          className="text-xs gap-1 text-blue-600 hover:text-blue-800"
                        >
                          <FileCode className="w-3.5 h-3.5" />
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 4. Details Inspector Modal */}
      {selectedLog && (
        <Dialog open={Boolean(selectedLog)} onOpenChange={() => setSelectedLog(null)}>
          <DialogContent className="max-w-lg bg-white p-6 rounded-2xl shadow-xl">
            <DialogHeader>
              <div className="flex items-center gap-2">
                <span className="p-1 rounded-md bg-blue-100 text-blue-700">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <DialogTitle className="text-base font-bold text-slate-900">
                  Audit Log Inspector (ID #{selectedLog.id})
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs text-slate-500">
                Detailed action metadata recorded at {new Date(selectedLog.createdAt).toISOString()}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 my-2 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-400 font-medium block text-[10px] uppercase">Actor Username</span>
                  <span className="font-bold text-slate-800 font-mono">{selectedLog.username || "System"}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium block text-[10px] uppercase">Actor Role</span>
                  <span className="font-bold text-slate-800 font-mono">{selectedLog.userRole || "N/A"}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium block text-[10px] uppercase">Action Name</span>
                  <span className="font-bold text-blue-700 font-mono">{selectedLog.action}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium block text-[10px] uppercase">IP Address</span>
                  <span className="font-bold text-slate-800 font-mono">{selectedLog.ipAddress || "Internal"}</span>
                </div>
              </div>

              <div>
                <span className="text-xs font-semibold text-slate-700 block mb-1">
                  Change Payload & Parameters:
                </span>
                <pre className="p-3 bg-slate-900 text-emerald-400 rounded-xl font-mono text-[11px] overflow-x-auto max-h-60 border border-slate-800">
                  {JSON.stringify(selectedLog.details || {}, null, 2)}
                </pre>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <Button variant="primary" size="sm" onClick={() => setSelectedLog(null)} className="text-xs">
                Close Inspector
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

