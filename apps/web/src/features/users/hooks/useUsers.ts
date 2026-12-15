import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { ACCESS_KINDS_WITH_ITEMS, CRUD_ACTIONS, MODULE_KEYS, Role, defaultAccessKind, isPortalRole, type MemberRecord, type ModulePermissions } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { errorMessage } from "@/lib/error-message";
import {
  usersApi,
  type CreateUserInput,
  type UserAccountItem,
} from "../services/users.service";
import type { BranchItem } from "../../organization/services/organization.service";
import { useCustomRoles } from "./useCustomRoles";
import { accountName } from "../lib/account-name";
import { tr } from "@/i18n";

export const usersKeys = {
  all: ["users"] as const,
};

/** Roles each actor may assign. Mirrors UsersController on the API (the real enforcement). */
function rolesAssignableBy(actor: Role): Role[] {
  switch (actor) {
    case Role.COMPANY_ADMIN:
      return Object.values(Role);
    case Role.BRANCH_ADMIN:
      return [Role.TRAINER, Role.MONITOR, Role.HR_ADMIN, Role.MANAGER, Role.EMPLOYEE, Role.CUSTOMER];
    default:
      return Object.values(Role).filter((r) => r !== Role.COMPANY_ADMIN);
  }
}

const emptyUserForm = (role: Role, branchId = ""): CreateUserInput => {
  const kind = defaultAccessKind(role);
  return {
    email: "",
    password: "",
    role,
    memberId: "",
    // A Branch Admin creating accounts starts from their own branch.
    access: { kind, ids: kind === "BRANCHES" && branchId ? [branchId] : [] },
  };
};

interface UseUsersOptions {
  /** Only fetch when the role may manage accounts. */
  enabled: boolean;
  actorRole: Role;
  /** The signed-in person's rights: only custom roles within them can be given (the API checks too). */
  actorCan: CanFn;
  /** The signed-in Branch Admin's branch (accounts they create are tied to it). */
  actorBranchId: string | null;
  branches: BranchItem[];
  members: MemberRecord[];
  selectedBranch: string;
  activeBranch: BranchItem | null;
  searchQuery: string;
}

/** User accounts: cached server state, header filtering, create dialog and enable/disable. */
export function useUsers({
  enabled,
  actorRole,
  actorCan,
  actorBranchId,
  branches,
  members,
  selectedBranch,
  activeBranch,
  searchQuery,
}: UseUsersOptions) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: usersKeys.all,
    queryFn: usersApi.getUsers,
    enabled,
  });

  useEffect(() => {
    if (query.error) toast.error(errorMessage(query.error, tr("Failed to load user accounts.")));
  }, [query.error]);

  const users = useMemo<UserAccountItem[]>(() => query.data ?? [], [query.data]);

  const customRoles = useCustomRoles(enabled);
  const givableBuiltIn = useQuery({
    queryKey: ["users", "givable-roles"],
    queryFn: usersApi.getGivableRoles,
    enabled: enabled && actorCan("users", "create"),
  });

  // A role can only be given by someone who holds every right in it (as the API checks).
  const holdsAll = useCallback(
    (modules: ModulePermissions) =>
      actorRole === Role.COMPANY_ADMIN || MODULE_KEYS.every((m) => CRUD_ACTIONS.every((a) => !modules[m]?.[a] || actorCan(m, a))),
    [actorRole, actorCan]
  );
  const givableRoles = useMemo(() => (customRoles.data ?? []).filter((r) => holdsAll(r.modules)), [customRoles.data, holdsAll]);

  const filteredUsers = useMemo(() => {
    let list = users;
    if (selectedBranch !== "ALL" && activeBranch) {
      list = list.filter(
        (u) =>
          u.role === Role.COMPANY_ADMIN ||
          u.branchId === activeBranch.id ||
          u.branchName?.toLowerCase() === activeBranch.name.toLowerCase(),
      );
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (u) =>
          accountName(u).toLowerCase().includes(q) ||
          (u.email && u.email.toLowerCase().includes(q)) ||
          u.role.toLowerCase().includes(q) ||
          (u.branchName && u.branchName.toLowerCase().includes(q)) ||
          (u.memberName && u.memberName.toLowerCase().includes(q)) ||
          (u.memberCode && u.memberCode.toLowerCase().includes(q)),
      );
    }
    return list;
  }, [users, selectedBranch, activeBranch, searchQuery]);

  const allowedRoles = useMemo(
    () => rolesAssignableBy(actorRole).filter((role) => givableBuiltIn.data?.includes(role) ?? true),
    [actorRole, givableBuiltIn.data]
  );
  const newForm = () =>
    emptyUserForm(allowedRoles[0], actorRole === Role.BRANCH_ADMIN ? actorBranchId || "" : "");

  const [isOpen, setIsOpen] = useState(false);
  const [form, setForm] = useState<CreateUserInput>(newForm);

  const createMutation = useMutation({
    mutationFn: usersApi.createUser,
    onSuccess: (res) => {
      toast.success(res.message);
      setIsOpen(false);
      setForm(newForm());
      queryClient.invalidateQueries({ queryKey: usersKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to create user."))),
  });

  const toggleMutation = useMutation({
    mutationFn: (vars: { id: string; isActive: boolean }) =>
      usersApi.toggleStatus(vars.id, vars.isActive),
    onSuccess: (res) => {
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: usersKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to update user status."))),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim()) || !form.password) {
      toast.error(tr("Please enter an email address and a password."));
      return;
    }
    const access = form.access ?? { kind: defaultAccessKind(form.role), ids: [] };
    if (ACCESS_KINDS_WITH_ITEMS.includes(access.kind) && !(access.ids ?? []).length && form.role !== Role.COMPANY_ADMIN) {
      toast.error(tr("Choose at least one branch, department or group under data access."));
      return;
    }
    if (isPortalRole(form.role) && !form.customRoleId && !form.memberId) {
      toast.error(tr("Please link a member record for this Member login."));
      return;
    }
    createMutation.mutate(form);
  };

  return {
    users,
    filteredUsers,
    openCreate: () => {
      setForm(newForm());
      setIsOpen(true);
    },
    toggleStatus: (userId: string, currentStatus: boolean) =>
      toggleMutation.mutate({ id: userId, isActive: !currentStatus }),
    /** Props for <CreateUserModal />. */
    createModal: {
      open: isOpen,
      onOpenChange: setIsOpen,
      userData: form,
      onDataChange: setForm,
      branchesList: branches,
      membersList: members,
      allowedRoles,
      customRoles: givableRoles,
      onSubmit: submit,
      isLoading: createMutation.isPending,
    },
  };
}
