import React from "react";
import { Card } from "@biometric/ui";
import { PERMISSION_MODULES, summarizeAccess, type ModuleKey, type ModulePermissions } from "@biometric/shared";
import type { RoleKey } from "../../hooks/useRolePermissions";
import { AccessMeter } from "./AccessMeter";

interface ComparisonMatrixProps {
  /** Built-in roles first, then the company's own roles. */
  roles: { key: RoleKey; label: string }[];
  modulesFor: (key: RoleKey) => ModulePermissions | undefined;
}

/** Read-only grid: every module against every role, so differences stand out. */
export const ComparisonMatrix: React.FC<ComparisonMatrixProps> = ({ roles, modulesFor }) => (
  <Card className="overflow-x-auto border border-slate-200 bg-white p-0">
    <table className="w-full min-w-176 border-collapse text-left text-xs">
      <thead>
        <tr className="border-b border-slate-200 bg-slate-50">
          <th scope="col" className="sticky left-0 bg-slate-50 px-4 py-3 font-semibold text-slate-700">
            Module
          </th>
          {roles.map((role) => (
            <th key={role.key} scope="col" className="px-3 py-3 font-semibold text-slate-700">
              {role.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {PERMISSION_MODULES.filter((m) => m.key !== "biometric_pins" && m.key !== "broadcasts").map((module) => {
          const key = module.key as ModuleKey;
          return (
            <tr key={key}>
              <th scope="row" className="sticky left-0 bg-white px-4 py-2.5 font-medium text-slate-800">
                {module.label}
              </th>
              {roles.map((role) => {
                const flags = modulesFor(role.key)?.[key];
                return (
                  <td key={role.key} className="px-3 py-2.5">
                    {flags ? (
                      <span className="inline-flex items-center gap-2 text-slate-600">
                        <AccessMeter flags={flags} />
                        {summarizeAccess(flags)}
                      </span>
                    ) : (
                      <span className="text-slate-400">Loading</span>
                    )}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  </Card>
);
