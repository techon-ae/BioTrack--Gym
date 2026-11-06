import React from "react";
import { Card, Badge } from "@biometric/ui";
import { ShieldCheck } from "lucide-react";

export const SuperAdminAuditView: React.FC = () => {
  return (
    <>
      <Card variant="dark" className="border-slate-800 p-0 overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-900/60">
          <h3 className="font-bold text-sm text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            System Security & Tenant Audit Trail
          </h3>
          <Badge variant="success">RLS Enforced</Badge>
        </div>
        <div className="divide-y divide-slate-800 text-xs">
          <div className="p-4 flex justify-between items-center hover:bg-slate-900/40">
            <div>
              <p className="font-semibold text-slate-200">Organization Initialized: Mphasis Biometric Global</p>
              <p className="text-[11px] text-slate-400 font-mono">Slug: mphasis-demo • Bangalore HQ & Abu Dhabi Hub</p>
            </div>
            <span className="text-[11px] font-mono text-slate-400">Seed Script Verified</span>
          </div>
          <div className="p-4 flex justify-between items-center hover:bg-slate-900/40">
            <div>
              <p className="font-semibold text-slate-200">Super Administrator Sign-in Verified</p>
              <p className="text-[11px] text-slate-400 font-mono">superadmin@mphasis.com • Signed JWT 24h</p>
            </div>
            <span className="text-[11px] font-mono text-emerald-400">SUCCESS</span>
          </div>
          <div className="p-4 flex justify-between items-center hover:bg-slate-900/40">
            <div>
              <p className="font-semibold text-slate-200">PostgreSQL Schema Migrations Synchronized</p>
              <p className="text-[11px] text-slate-400 font-mono">drizzle/0000_massive_firebird.sql • 0 errors</p>
            </div>
            <span className="text-[11px] font-mono text-blue-400">APPLIED</span>
          </div>
        </div>
      </Card>
    </>
  );
};
