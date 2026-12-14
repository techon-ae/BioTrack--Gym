import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import type { CustomRoleItem } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { usersApi, type ChangeRoleInput, type CustomRoleInput } from "../services/users.service";
import { tr } from "@/i18n";

export const customRolesKey = ["custom-roles"] as const;
/** Same key as usersKeys.all in useUsers (not imported, to avoid a circular import). */
const usersListKey = ["users"] as const;

/** The company's own roles (for the role editor, the user form and the users list). */
export function useCustomRoles(enabled = true) {
  return useQuery({ queryKey: customRolesKey, queryFn: usersApi.getCustomRoles, enabled, staleTime: 30_000 });
}

/** Add, rename, delete a role, and give an account another role. */
export function useCustomRoleMutations() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: customRolesKey });
  const store = (role: CustomRoleItem) =>
    queryClient.setQueryData<CustomRoleItem[]>(customRolesKey, (rows) => {
      const others = (rows ?? []).filter((r) => r.id !== role.id);
      return [...others, role].sort((a, b) => a.name.localeCompare(b.name));
    });
  const onError = (fallback: string) => (err: unknown) => toast.error(errorMessage(err, fallback));

  const create = useMutation({
    mutationFn: (data: CustomRoleInput) => usersApi.createCustomRole(data),
    onSuccess: (role) => {
      store(role);
      toast.success(tr("Role \"{name}\" added. Adjust what it can do below, then save.", { name: role.name }));
    },
    onError: onError(tr("Could not add the role.")),
  });

  const rename = useMutation({
    mutationFn: ({ id, ...data }: { id: string; name: string; description?: string }) => usersApi.updateCustomRole(id, data),
    onSuccess: (role) => {
      store(role);
      queryClient.invalidateQueries({ queryKey: usersListKey });
      toast.success(tr("Role saved as \"{name}\".", { name: role.name }));
    },
    onError: onError(tr("Could not rename the role.")),
  });

  const remove = useMutation({
    mutationFn: (id: string) => usersApi.deleteCustomRole(id),
    onSuccess: (res) => {
      refresh();
      toast.success(res.message);
    },
    onError: onError(tr("Could not delete the role.")),
  });

  const changeUserRole = useMutation({
    mutationFn: ({ userId, data }: { userId: string; data: ChangeRoleInput }) => usersApi.changeUserRole(userId, data),
    onSuccess: (res) => {
      refresh();
      queryClient.invalidateQueries({ queryKey: usersListKey });
      toast.success(res.message);
    },
    onError: onError(tr("Could not change the role.")),
  });

  return { create, rename, remove, changeUserRole, store };
}
