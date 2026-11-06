import React from "react";
import { Button, Card, Badge } from "@biometric/ui";

export const SuperAdminPlansView: React.FC = () => {
  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card variant="dark" className="border-slate-800 p-6 space-y-4">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-bold text-lg text-white">STARTER</h3>
              <p className="text-xs text-slate-400">Small business & single branch</p>
            </div>
            <Badge variant="info">Tier 1</Badge>
          </div>
          <div className="text-2xl font-bold text-white">$49 <span className="text-xs text-slate-400 font-normal">/ month</span></div>
          <ul className="text-xs text-slate-300 space-y-2 py-3 border-y border-slate-800">
            <li>• Max 1 Branch</li>
            <li>• Up to 50 Employees</li>
            <li>• Up to 2 Biometric Terminals</li>
            <li>• Daily Attendance Reports</li>
          </ul>
          <Button variant="dark" size="sm" className="w-full text-xs">Edit Plan Limits</Button>
        </Card>

        <Card variant="dark" className="border-blue-600/60 p-6 space-y-4 bg-blue-950/20">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-bold text-lg text-white">PRO (Default)</h3>
              <p className="text-xs text-slate-400">Multi-branch enterprise</p>
            </div>
            <Badge variant="info">Popular</Badge>
          </div>
          <div className="text-2xl font-bold text-white">$149 <span className="text-xs text-slate-400 font-normal">/ month</span></div>
          <ul className="text-xs text-slate-300 space-y-2 py-3 border-y border-slate-800">
            <li>• Up to 10 Branches</li>
            <li>• Up to 500 Employees</li>
            <li>• Up to 15 Biometric Terminals</li>
            <li>• Real-time Push Telemetry (Port 4370)</li>
          </ul>
          <Button variant="primary" size="sm" className="w-full text-xs">Edit Plan Limits</Button>
        </Card>

        <Card variant="dark" className="border-slate-800 p-6 space-y-4">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-bold text-lg text-white">ENTERPRISE</h3>
              <p className="text-xs text-slate-400">Unlimited global deployments</p>
            </div>
            <Badge variant="success">Unlimited</Badge>
          </div>
          <div className="text-2xl font-bold text-white">Custom <span className="text-xs text-slate-400 font-normal">quote</span></div>
          <ul className="text-xs text-slate-300 space-y-2 py-3 border-y border-slate-800">
            <li>• Unlimited Branches</li>
            <li>• Unlimited Employees</li>
            <li>• Unlimited Terminals</li>
            <li>• Dedicated PostgreSQL Schema & Priority SLA</li>
          </ul>
          <Button variant="dark" size="sm" className="w-full text-xs">Edit Plan Limits</Button>
        </Card>
      </div>
    </>
  );
};
