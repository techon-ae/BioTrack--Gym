import React from "react";
import { Card, Badge } from "@biometric/ui";
import { Cpu, Radio } from "lucide-react";

export const SuperAdminDevicesView: React.FC = () => {
  return (
    <>
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Card variant="dark" className="border-slate-800 p-5 space-y-3">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg bg-blue-950 text-blue-400 flex items-center justify-center">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-white">Bangalore HQ - Gate 01</h4>
                  <p className="text-xs text-slate-400 font-mono">SN: BIO-9921 • 192.168.1.101</p>
                </div>
              </div>
              <Badge variant="success">ONLINE</Badge>
            </div>
            <div className="text-xs text-slate-400 space-y-1 pt-2 border-t border-slate-800">
              <p>Tenant: Mphasis Biometric Global (mphasis-demo)</p>
              <p>Mode: Face + Fingerprint • Port 4370 TCP</p>
            </div>
          </Card>

          <Card variant="dark" className="border-slate-800 p-5 space-y-3">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg bg-blue-950 text-blue-400 flex items-center justify-center">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-white">Bangalore HQ - Gate 02</h4>
                  <p className="text-xs text-slate-400 font-mono">SN: BIO-9922 • 192.168.1.102</p>
                </div>
              </div>
              <Badge variant="success">ONLINE</Badge>
            </div>
            <div className="text-xs text-slate-400 space-y-1 pt-2 border-t border-slate-800">
              <p>Tenant: Mphasis Biometric Global (mphasis-demo)</p>
              <p>Mode: Fingerprint + Card • Port 4370 TCP</p>
            </div>
          </Card>

          <Card variant="dark" className="border-slate-800 p-5 space-y-3">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg bg-purple-950 text-purple-400 flex items-center justify-center">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-white">Abu Dhabi Hub - Terminal 01</h4>
                  <p className="text-xs text-slate-400 font-mono">SN: BIO-9924 • 10.20.1.50</p>
                </div>
              </div>
              <Badge variant="success">ONLINE</Badge>
            </div>
            <div className="text-xs text-slate-400 space-y-1 pt-2 border-t border-slate-800">
              <p>Tenant: Mphasis Biometric Global (mphasis-demo)</p>
              <p>Mode: Face Recognition • Port 4370 TCP</p>
            </div>
          </Card>
        </div>

        <Card variant="dark" className="border-slate-800 p-6 space-y-4">
          <div className="flex justify-between items-center pb-3 border-b border-slate-800">
            <h3 className="font-bold text-base text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-400" />
              Master Push Server Port 4370 Listener
            </h3>
            <Badge variant="success">TCP Listener Active</Badge>
          </div>
          <p className="text-xs text-slate-400">
            The Node.js Push daemon listens for incoming TCP telemetry packets on port 4370. Devices authenticate via their registered Serial Number, matching the tenant company in PostgreSQL before biometric log ingestion.
          </p>
        </Card>
      </div>
    </>
  );
};
