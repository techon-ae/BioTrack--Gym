import React from "react";
import { Card } from "@biometric/ui";
import { Database, Server } from "lucide-react";

export const SuperAdminSystemView: React.FC = () => {
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card variant="dark" className="border-slate-800 p-5 space-y-3">
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <Server className="w-4 h-4 text-blue-400" />
            NestJS Backend API Cluster
          </h3>
          <div className="space-y-2 text-xs text-slate-300">
            <p className="flex justify-between">
              <span className="text-slate-400">Runtime:</span>
              <span className="font-mono">Node.js v22.15.0</span>
            </p>
            <p className="flex justify-between">
              <span className="text-slate-400">Port:</span>
              <span className="font-mono">4000 (REST + Swagger)</span>
            </p>
            <p className="flex justify-between">
              <span className="text-slate-400">Push Listener Port:</span>
              <span className="font-mono text-emerald-400">4370 TCP (Push SDK)</span>
            </p>
            <p className="flex justify-between">
              <span className="text-slate-400">Swagger Docs:</span>
              <span className="font-mono text-blue-400">/api/docs</span>
            </p>
          </div>
        </Card>

        <Card variant="dark" className="border-slate-800 p-5 space-y-3">
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-400" />
            PostgreSQL 16 Connection Pool
          </h3>
          <div className="space-y-2 text-xs text-slate-300">
            <p className="flex justify-between">
              <span className="text-slate-400">Engine:</span>
              <span className="font-mono">PostgreSQL 16.1 (Alpine)</span>
            </p>
            <p className="flex justify-between">
              <span className="text-slate-400">ORM:</span>
              <span className="font-mono">Drizzle ORM v0.45.1</span>
            </p>
            <p className="flex justify-between">
              <span className="text-slate-400">Connection:</span>
              <span className="font-mono text-emerald-400">Host localhost:5432 (biometric)</span>
            </p>
            <p className="flex justify-between">
              <span className="text-slate-400">Isolation:</span>
              <span className="font-mono text-blue-400">Tenant organization_id Indexing</span>
            </p>
          </div>
        </Card>
      </div>
    </>
  );
};
