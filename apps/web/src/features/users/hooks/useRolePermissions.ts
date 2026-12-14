import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import {
  DEFAULT_ROLE_PERMISSIONS,
  MODULE_KEYS,
  Role,
  fitFlagsToModule,
  fullAccess,
  noAccess,
  normalizeActionFlags,
  readOnly,
  type ActionFlags,
  type CustomRoleItem,
  type ModuleKey,
  type ModulePermissions,
  type RolePermissionsConfig,
} from "@biometric/shared";
import { usersApi } from "../services/users.service";
import { customRolesKey, useCustomRoles } from "./useCustomRoles";
import { tr } from "@/i18n";

const QUERY_KEY = ["role-permissions"] as const;

/**
 * A role in the editor: a built-in role ("BRANCH_ADMIN") or a company-made one
 * ("custom:<id>"). Both are edited the same way; only saving differs.
 */
export type RoleKey = Role | `custom:${string}`;

export const customKey = (id: string): RoleKey => `custom:${id}`;
export const customIdOf = (key: RoleKey): string | null => (key.startsWith("custom:") ? key.slice(7) : null);

export type PresetId = "defaults" | "view-only" | "full" | "none";

export const PRESET_OPTIONS: { id: PresetId; label: string; hint: string }[] = [
  { id: "defaults", label: "Role defaults", hint: "What this role (or its base) gets out of the box" },
  { id: "view-only", label: "View only everywhere", hint: "Read on every module, nothing else" },
  { id: "full", label: "Full access", hint: "Create, read, update and delete everywhere" },
  { id: "none", label: "No access", hint: "Turn every module off" },
];

const sameFlags = (a: ActionFlags, b: ActionFlags) =>
  a.create === b.create && a.read === b.read && a.update === b.update && a.delete === b.delete;

function buildPreset(preset: PresetId, base: Role): ModulePermissions {
  if (preset === "defaults") return structuredClone(DEFAULT_ROLE_PERMISSIONS[base]);
  const make = preset === "full" ? fullAccess : preset === "view-only" ? readOnly : noAccess;
  return Object.fromEntries(MODULE_KEYS.map((key) => [key, fitFlagsToModule(key, make())])) as ModulePermissions;
}

/** Loads every role's rights (built-in and custom) and keeps unsaved edits per role until saved or discarded. */
export function useRolePermissions() {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Partial<Record<RoleKey, ModulePermissions>>>({});

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => usersApi.getRolePermissions(),
  });
  const customRoles = useCustomRoles();

  const saved = useMemo(() => {
    const map = {} as Record<RoleKey, ModulePermissions>;
    for (const row of query.data ?? []) map[row.role] = row.modules;
    for (const role of customRoles.data ?? []) map[customKey(role.id)] = role.modules;
    return map;
  }, [query.data, customRoles.data]);

  /** Whose defaults the "Role defaults" preset uses: the built-in role itself; Member's for a custom role. */
  const baseOf = useCallback((key: RoleKey): Role => (customIdOf(key) ? Role.EMPLOYEE : (key as Role)), []);

  const modulesFor = useCallback(
    (key: RoleKey): ModulePermissions | undefined => drafts[key] ?? saved[key],
    [drafts, saved],
  );

  const changedModules = useCallback(
    (key: RoleKey): ModuleKey[] => {
      const draft = drafts[key];
      const base = saved[key];
      if (!draft || !base) return [];
      return MODULE_KEYS.filter((k) => !sameFlags(draft[k], base[k]));
    },
    [drafts, saved],
  );

  const setModuleFlags = useCallback(
    (key: RoleKey, module: ModuleKey, flags: Partial<ActionFlags>) => {
      setDrafts((prev) => {
        const current = prev[key] ?? saved[key];
        if (!current) return prev;
        return { ...prev, [key]: { ...current, [module]: normalizeActionFlags(flags) } };
      });
    },
    [saved],
  );

  const setManyModules = useCallback(
    (key: RoleKey, modules: readonly ModuleKey[], make: () => ActionFlags) => {
      setDrafts((prev) => {
        const current = prev[key] ?? saved[key];
        if (!current) return prev;
        const next = { ...current };
        for (const m of modules) next[m] = fitFlagsToModule(m, make());
        return { ...prev, [key]: next };
      });
    },
    [saved],
  );

  const applyPreset = useCallback(
    (key: RoleKey, preset: PresetId) => setDrafts((prev) => ({ ...prev, [key]: buildPreset(preset, baseOf(key)) })),
    [baseOf],
  );

  const discard = useCallback((key: RoleKey) => {
    setDrafts((prev) => {
      const { [key]: _removed, ...rest } = prev;
      return rest;
    });
  }, []);

  const saveMutation = useMutation({
    mutationFn: async ({ key, modules }: { key: RoleKey; modules: ModulePermissions }) => {
      const id = customIdOf(key);
      if (id) return { key, custom: await usersApi.updateCustomRolePermissions(id, modules) };
      return { key, builtIn: await usersApi.updateRolePermissions(key as Role, modules) };
    },
    onSuccess: (result: { key: RoleKey; builtIn?: RolePermissionsConfig; custom?: CustomRoleItem }) => {
      if (result.builtIn) {
        const row = result.builtIn;
        queryClient.setQueryData<RolePermissionsConfig[]>(QUERY_KEY, (rows) =>
          (rows ?? []).map((r) => (r.role === row.role ? row : r)),
        );
      }
      if (result.custom) {
        const role = result.custom;
        queryClient.setQueryData<CustomRoleItem[]>(customRolesKey, (rows) =>
          (rows ?? []).map((r) => (r.id === role.id ? role : r)),
        );
      }
      discard(result.key);
      toast.success(tr("Permissions saved. People signed in with this role get them on their next request."));
    },
    onError: (error: Error) => toast.error(error.message || tr("Could not save permissions.")),
  });

  const resetMutation = useMutation({
    mutationFn: (role: Role) => usersApi.resetRolePermissions(role),
    onSuccess: (result: RolePermissionsConfig) => {
      queryClient.setQueryData<RolePermissionsConfig[]>(QUERY_KEY, (rows) =>
        (rows ?? []).map((row) => (row.role === result.role ? result : row)),
      );
      discard(result.role);
      toast.success(tr("Role reset to its defaults."));
    },
    onError: (error: Error) => toast.error(error.message || tr("Could not reset this role.")),
  });

  const saveRole = useCallback(
    (key: RoleKey) => {
      const modules = drafts[key];
      if (modules) saveMutation.mutate({ key, modules });
    },
    [drafts, saveMutation],
  );

  return {
    isLoading: query.isLoading || customRoles.isLoading,
    loadError: (query.error ?? customRoles.error) as Error | null,
    reload: () => {
      query.refetch();
      customRoles.refetch();
    },
    customRoles: customRoles.data ?? [],
    modulesFor,
    savedFor: (key: RoleKey) => saved[key],
    changedModules,
    setModuleFlags,
    setManyModules,
    applyPreset,
    discard,
    saveRole,
    /** Built-in roles only; a custom role uses the "Role defaults" preset of its base. */
    resetRole: (role: Role) => resetMutation.mutate(role),
    isSaving: saveMutation.isPending,
    isResetting: resetMutation.isPending,
  };
}
