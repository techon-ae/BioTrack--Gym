import React from "react";
import {
  Button,
  Card,
  ChevronDown,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@biometric/ui";
import {
  fullAccess,
  noAccess,
  readOnly,
  type ActionFlags,
  type ModuleKey,
  type ModulePermissions,
  type PermissionModuleDef,
} from "@biometric/shared";
import { ModuleAccessRow } from "./ModuleAccessRow";
import { tr } from "@/i18n";

interface AreaSectionProps {
  area: string;
  modules: readonly PermissionModuleDef[];
  values: ModulePermissions;
  changed: ReadonlySet<ModuleKey>;
  locked: boolean;
  onChangeModule: (module: ModuleKey, flags: ActionFlags) => void;
  onChangeMany: (modules: readonly ModuleKey[], make: () => ActionFlags) => void;
}

/** A visual group of modules. The area has no permission of its own; "Set all" only edits each module below it. */
export const AreaSection: React.FC<AreaSectionProps> = ({
  area,
  modules,
  values,
  changed,
  locked,
  onChangeModule,
  onChangeMany,
}) => {
  const keys = modules.map((m) => m.key as ModuleKey);
  return (
    <section aria-label={tr(area)}>
      <div className="mb-3 flex items-center justify-between px-1">
        <h3 className="text-base font-semibold text-slate-900">{tr(area)}</h3>
        {!locked && (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-1 text-xs text-slate-500">
                {tr("Set all in {area}", { area: tr(area) })}
                <ChevronDown className="h-3 w-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onChangeMany(keys, noAccess)}>{tr("No access")}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onChangeMany(keys, readOnly)}>{tr("View only")}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onChangeMany(keys, fullAccess)}>{tr("Full access")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <Card className="overflow-hidden border border-slate-200 bg-white p-0">
        <ul className="-mb-px grid grid-cols-1 2xl:grid-cols-2">
          {modules.map((module) => {
            const key = module.key as ModuleKey;
            return (
              <ModuleAccessRow
                key={key}
                module={module}
                flags={values[key]}
                changed={changed.has(key)}
                locked={locked}
                onChange={(flags) => onChangeModule(key, flags)}
              />
            );
          })}
        </ul>
      </Card>
    </section>
  );
};
