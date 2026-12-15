import React, { useMemo, useState } from "react";
import {
  Button,
  Card,
  ChevronDown,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  Input,
  Pencil,
  RotateCcw,
  Search,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  Trash2,
} from "@biometric/ui";
import {
  MODULE_KEYS,
  PERMISSION_MODULES,
  Role,
  type ActionFlags,
  type ModuleKey,
  type ModulePermissions,
  type PermissionModuleDef,
} from "@biometric/shared";
import { PRESET_OPTIONS, customKey, useRolePermissions, type RoleKey } from "../hooks/useRolePermissions";
import { useCustomRoleMutations } from "../hooks/useCustomRoles";
import { AreaSection } from "./role-permissions/AreaSection";
import { ComparisonMatrix } from "./role-permissions/ComparisonMatrix";
import { CustomRoleDialog } from "./role-permissions/CustomRoleDialog";
import { RoleList, type RoleTab } from "./role-permissions/RoleList";
import { ROLE_META } from "./role-permissions/role-meta";
import { tr } from "@/i18n";

type ViewMode = "edit" | "compare";

function groupByArea(modules: readonly PermissionModuleDef[]): [string, PermissionModuleDef[]][] {
  const groups = new Map<string, PermissionModuleDef[]>();
  for (const module of modules) {
    groups.set(module.area, [...(groups.get(module.area) ?? []), module]);
  }
  return [...groups.entries()];
}

/** A quick read on how much of the portal a role can use. */
function describeReach(modules?: ModulePermissions): string {
  if (!modules) return "";
  const visible = MODULE_KEYS.filter((key) => modules[key].read).length;
  const editable = MODULE_KEYS.filter((key) => modules[key].create || modules[key].update || modules[key].delete).length;
  return tr("Can see {visible} of {total} modules and change {editable}", { visible, total: MODULE_KEYS.length, editable });
}

export const RolePermissionsView: React.FC = () => {
  const permissions = useRolePermissions();
  const roleMutations = useCustomRoleMutations();
  const [role, setRole] = useState<RoleKey>(Role.TRAINER);
  const [mode, setMode] = useState<ViewMode>("edit");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<"add" | "rename" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const customRole = permissions.customRoles.find((r) => customKey(r.id) === role) ?? null;
  const tabs: RoleTab[] = [
    ...ROLE_META.filter((r) => r.listed).map((r) => ({ key: r.id as RoleKey, label: r.label, locked: r.locked, custom: false })),
    ...permissions.customRoles.map((r) => ({
      key: customKey(r.id),
      label: r.name,
      locked: false,
      custom: true,
      note: `${r.userCount} ${r.userCount === 1 ? "account" : "accounts"}`,
    })),
  ];
  const builtIn = ROLE_META.find((r) => r.id === role);
  const meta = customRole
    ? {
        label: customRole.name,
        summary: `${customRole.description ? `${customRole.description}. ` : ""}${customRole.userCount} ${
          customRole.userCount === 1 ? tr("account has") : tr("accounts have")
        } this role. Whose data each person sees is set on their account.`,
        locked: false,
      }
    : (builtIn ?? ROLE_META[0]);
  const values = permissions.modulesFor(role);
  const changed = useMemo(() => new Set<ModuleKey>(permissions.changedModules(role)), [permissions, role]);

  const visibleGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const shown = PERMISSION_MODULES;
    const matching = q
      ? shown.filter(
          (m) =>
            m.label.toLowerCase().includes(q) ||
            tr(m.label).toLowerCase().includes(q) ||
            m.description.toLowerCase().includes(q) ||
            m.area.toLowerCase().includes(q),
        )
      : shown;
    return groupByArea(matching);
  }, [search]);

  if (permissions.isLoading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (permissions.loadError || !values) {
    return (
      <EmptyState
        title={tr("Could not load role permissions")}
        description={permissions.loadError?.message ?? tr("Try again in a moment.")}
        action={
          <Button variant="outline" size="sm" onClick={() => permissions.reload()}>
            {tr("Try again")}
          </Button>
        }
      />
    );
  }

  const changeModule = (module: ModuleKey, flags: ActionFlags) => permissions.setModuleFlags(role, module, flags);
  const changeMany = (modules: readonly ModuleKey[], make: () => ActionFlags) =>
    permissions.setManyModules(role, modules, make);

  return (
    <div className="space-y-6 pb-28">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{tr("Who can do what")}</h2>
          <p className="mt-1 max-w-prose text-sm leading-relaxed text-slate-500">
            {tr("Pick a role, then choose what it can do in each module. Every module is set on its own.")}
          </p>
        </div>
        <Tabs value={mode} onValueChange={(value) => setMode(value as ViewMode)}>
          <TabsList>
            <TabsTrigger value="edit">{tr("Edit a role")}</TabsTrigger>
            <TabsTrigger value="compare">{tr("Compare roles")}</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {mode === "compare" ? (
        <ComparisonMatrix roles={tabs} modulesFor={permissions.modulesFor} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start">
          <RoleList tabs={tabs} selected={role} onSelect={setRole} onAdd={() => setDialog("add")} />
          <div className="min-w-0 space-y-6">
          <Card className="border border-slate-200 bg-white p-0">
            <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-900">{tr(meta.label)}.</span> {tr(meta.summary)}{" "}
                <span className="text-slate-500">{describeReach(values)}.</span>
              </p>
              {!meta.locked && (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                        {tr("Start from a preset")}
                        <ChevronDown className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-64">
                      {PRESET_OPTIONS.map((preset) => (
                        <DropdownMenuItem key={preset.id} onSelect={() => permissions.applyPreset(role, preset.id)}>
                          <span>
                            <span className="block font-semibold text-slate-800">{tr(preset.label)}</span>
                            <span className="block text-[11px] text-slate-500">{tr(preset.hint)}</span>
                          </span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  {customRole ? (
                    <>
                      <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-slate-600" onClick={() => setDialog("rename")}>
                        <Pencil className="h-3.5 w-3.5" />
                        {tr("Rename")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="gap-1.5 text-xs text-rose-600"
                        onClick={() => setConfirmDelete(true)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {tr("Delete")}
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5 text-xs text-slate-600"
                      disabled={permissions.isResetting}
                      onClick={() => permissions.resetRole(role as Role)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {tr("Reset to defaults")}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </Card>

          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={tr("Find a module, for example shifts")}
              aria-label={tr("Find a module")}
              className="ps-10"
            />
          </div>

          {visibleGroups.length === 0 ? (
            <EmptyState title={tr("No module matches")} description={tr("Try a different word, such as shifts or devices.")} />
          ) : (
            <div className="space-y-6">
              {visibleGroups.map(([area, modules]) => (
                <AreaSection
                  key={area}
                  area={area}
                  modules={modules}
                  values={values}
                  changed={changed}
                  locked={meta.locked}
                  onChangeModule={changeModule}
                  onChangeMany={changeMany}
                />
              ))}
            </div>
          )}

          {changed.size > 0 && (
            <div
              role="region"
              aria-label={tr("Unsaved changes")}
              className="sticky bottom-4 z-20 flex flex-col gap-3 rounded-2xl border border-blue-200 bg-white px-5 py-4 shadow-lg sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-sm text-slate-700">
                <span className="font-semibold text-slate-900">
                  {tr("{size} {v} changed", { size: changed.size, v: changed.size === 1 ? tr("module") : tr("modules") })}
                </span>{" " + tr("for {label}. Nothing applies until you save.", { label: tr(meta.label) })}
              </p>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => permissions.discard(role)}>
                  {tr("Discard changes")}
                </Button>
                <Button size="sm" disabled={permissions.isSaving} onClick={() => permissions.saveRole(role)}>
                  {permissions.isSaving ? tr("Saving") : tr("Save changes")}
                </Button>
              </div>
            </div>
          )}
          </div>
        </div>
      )}

      <CustomRoleDialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        role={dialog === "rename" ? customRole : null}
        isSaving={roleMutations.create.isPending || roleMutations.rename.isPending}
        onSubmit={(data) => {
          if (dialog === "rename" && customRole) {
            roleMutations.rename.mutate(
              { id: customRole.id, name: data.name, description: data.description },
              { onSuccess: () => setDialog(null) },
            );
            return;
          }
          roleMutations.create.mutate({ name: data.name, description: data.description }, {
            onSuccess: (created) => {
              setDialog(null);
              setMode("edit");
              setRole(customKey(created.id));
            },
          });
        }}
      />

      <ConfirmDialog
        open={confirmDelete && customRole !== null}
        onOpenChange={setConfirmDelete}
        title={tr("Delete {v}?", { v: customRole?.name ?? tr("role") })}
        description={
          customRole && customRole.userCount > 0
            ? tr("{userCount} {v} this role. Give them another role in Users first; a role in use cannot be deleted.", { userCount: customRole.userCount, v: customRole.userCount === 1 ? tr("account has") : tr("accounts have") })
            : tr("Nobody has this role. It is removed for good.")
        }
        confirmLabel={tr("Delete role")}
        isLoading={roleMutations.remove.isPending}
        onConfirm={() =>
          customRole &&
          roleMutations.remove.mutate(customRole.id, {
            onSuccess: () => {
              setConfirmDelete(false);
              setRole(Role.TRAINER);
            },
            onError: () => setConfirmDelete(false),
          })
        }
      />
    </div>
  );
};
