import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import {
  DEFAULT_ROLE_PERMISSIONS,
  MODULE_KEYS,
  Role,
  fullAccess,
  noAccess,
  normalizeActionFlags,
  readOnly,
  type ActionFlags,
  type ModuleKey,
  type ModulePermissions,
  type RolePermissionsConfig,
} from "@biometric/shared";
import { usersApi } from "../services/users.service";

const QUERY_KEY = ["role-permissions"] as const;

export type PresetId = "defaults" | "view-only" | "full" | "none";

export const PRESET_OPTIONS: { id: PresetId; label: string; hint: string }[] = [
  { id: "defaults", label: "Role defaults", hint: "What this role gets out of the box" },
  { id: "view-only", label: "View only everywhere", hint: "Read on every module, nothing else" },
  { id: "full", label: "Full access", hint: "Create, read, update and delete everywhere" },
  { id: "none", label: "No access", hint: "Turn every module off" },
];

const sameFlags = (a: ActionFlags, b: ActionFlags) =>
  a.create === b.create && a.read === b.read && a.update === b.update && a.delete === b.delete;

function buildPreset(preset: PresetId, role: Role): ModulePermissions {
  if (preset === "defaults") return structuredClone(DEFAULT_ROLE_PERMISSIONS[role]);
  const make = preset === "full" ? fullAccess : preset === "view-only" ? readOnly : noAccess;
  return Object.fromEntries(MODULE_KEYS.map((key) => [key, make()])) as ModulePermissions;
}

/** Loads every role's rights and keeps unsaved edits per role until they are saved or discarded. */
export function useRolePermissions() {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Partial<Record<Role, ModulePermissions>>>({});

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => usersApi.getRolePermissions(),
  });

  const saved = useMemo(() => {
    const map = {} as Record<Role, ModulePermissions>;
    for (const row of query.data ?? []) map[row.role] = row.modules;
    return map;
  }, [query.data]);

  const modulesFor = useCallback(
    (role: Role): ModulePermissions | undefined => drafts[role] ?? saved[role],
    [drafts, saved],
  );

  const changedModules = useCallback(
    (role: Role): ModuleKey[] => {
      const draft = drafts[role];
      const base = saved[role];
      if (!draft || !base) return [];
      return MODULE_KEYS.filter((key) => !sameFlags(draft[key], base[key]));
    },
    [drafts, saved],
  );

  const setModuleFlags = useCallback(
    (role: Role, module: ModuleKey, flags: Partial<ActionFlags>) => {
      setDrafts((prev) => {
        const current = prev[role] ?? saved[role];
        if (!current) return prev;
        return { ...prev, [role]: { ...current, [module]: normalizeActionFlags(flags) } };
      });
    },
    [saved],
  );

  const setManyModules = useCallback(
    (role: Role, modules: readonly ModuleKey[], make: () => ActionFlags) => {
      setDrafts((prev) => {
        const current = prev[role] ?? saved[role];
        if (!current) return prev;
        const next = { ...current };
        for (const key of modules) next[key] = make();
        return { ...prev, [role]: next };
      });
    },
    [saved],
  );

  const applyPreset = useCallback((role: Role, preset: PresetId) => {
    setDrafts((prev) => ({ ...prev, [role]: buildPreset(preset, role) }));
  }, []);

  const discard = useCallback((role: Role) => {
    setDrafts((prev) => {
      const { [role]: _removed, ...rest } = prev;
      return rest;
    });
  }, []);

  const saveMutation = useMutation({
    mutationFn: ({ role, modules }: { role: Role; modules: ModulePermissions }) =>
      usersApi.updateRolePermissions(role, modules),
    onSuccess: (result: RolePermissionsConfig) => {
      queryClient.setQueryData<RolePermissionsConfig[]>(QUERY_KEY, (rows) =>
        (rows ?? []).map((row) => (row.role === result.role ? result : row)),
      );
      discard(result.role);
      toast.success("Permissions saved. People signed in as this role get them on their next request.");
    },
    onError: (error: Error) => toast.error(error.message || "Could not save permissions."),
  });

  const resetMutation = useMutation({
    mutationFn: (role: Role) => usersApi.resetRolePermissions(role),
    onSuccess: (result: RolePermissionsConfig) => {
      queryClient.setQueryData<RolePermissionsConfig[]>(QUERY_KEY, (rows) =>
        (rows ?? []).map((row) => (row.role === result.role ? result : row)),
      );
      discard(result.role);
      toast.success("Role reset to its defaults.");
    },
    onError: (error: Error) => toast.error(error.message || "Could not reset this role."),
  });

  const saveRole = useCallback(
    (role: Role) => {
      const modules = drafts[role];
      if (modules) saveMutation.mutate({ role, modules });
    },
    [drafts, saveMutation],
  );

  return {
    isLoading: query.isLoading,
    loadError: query.error as Error | null,
    reload: query.refetch,
    modulesFor,
    savedFor: (role: Role) => saved[role],
    changedModules,
    setModuleFlags,
    setManyModules,
    applyPreset,
    discard,
    saveRole,
    resetRole: (role: Role) => resetMutation.mutate(role),
    isSaving: saveMutation.isPending,
    isResetting: resetMutation.isPending,
  };
}
