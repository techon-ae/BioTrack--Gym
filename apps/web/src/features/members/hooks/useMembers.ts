import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useUiStore } from "@/stores/useUiStore";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import type { MemberGroupRecord, MemberRecord } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { MEMBERS_PAGE_SIZE, MEMBERS_PAGE_SIZES, membersApi } from "../services/members.service";
import type {
  BranchItem,
  DepartmentItem,
  DesignationItem,
} from "../../organization/services/organization.service";
import { localToday } from "@/lib/local-date";
import type { EditMemberValues } from "../components/EditMemberModal";
import { useMemberRules } from "./useMemberRules";
import { tr } from "@/i18n";
import { membershipsApi } from "@/features/memberships/services/memberships.service";
import { receiptToast } from "@/features/memberships/hooks/useMemberships";
import { EMPTY_SALE, type FirstSale } from "../components/SaleFields";
export const membersKeys = {
  members: ["members", "list"] as const,
  options: ["members", "options"] as const,
  detail: ["members", "detail"] as const,
  groups: ["members", "groups"] as const,
};

const today = localToday;

const emptyMemberForm = () => ({
  memberCode: "",
  devicePin: "",
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  mobile: "",
  gender: "",
  birthDate: "",
  passportNo: "",
  cardNo: "",
  referenceNo: "",
  nationality: "",
  nationalId: "",
  idExpiryDate: "",
  address: "",
  city: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  bloodGroup: "",
  heightCm: "",
  weightKg: "",
  medicalNotes: "",
  fitnessGoal: "",
  source: "",
  notes: "",
  devicePrivilege: "USER",
  branchId: "",
  joinDate: today(),
  status: "ACTIVE" as "ACTIVE" | "INACTIVE",
});

/** The edit form's starting values: the member as saved (empty strings for blanks). */
const editFormOf = (emp: MemberRecord | null): EditMemberValues => ({
  firstName: emp?.firstName ?? "",
  lastName: emp?.lastName ?? "",
  email: emp?.email ?? "",
  phone: emp?.phone ?? "",
  mobile: emp?.mobile ?? "",
  gender: emp?.gender ?? "",
  birthDate: emp?.birthDate ?? "",
  passportNo: emp?.passportNo ?? "",
  cardNo: emp?.cardNo ?? "",
  referenceNo: emp?.referenceNo ?? "",
  nationality: emp?.nationality ?? "",
  nationalId: emp?.nationalId ?? "",
  idExpiryDate: emp?.idExpiryDate ?? "",
  address: emp?.address ?? "",
  city: emp?.city ?? "",
  emergencyContactName: emp?.emergencyContactName ?? "",
  emergencyContactPhone: emp?.emergencyContactPhone ?? "",
  bloodGroup: emp?.bloodGroup ?? "",
  heightCm: emp?.heightCm ?? "",
  weightKg: emp?.weightKg ?? "",
  medicalNotes: emp?.medicalNotes ?? "",
  fitnessGoal: emp?.fitnessGoal ?? "",
  source: emp?.source ?? "",
  notes: emp?.notes ?? "",
  devicePrivilege: emp?.devicePrivilege ?? "USER",
  joinDate: emp?.joinDate ?? "",
});

const EMPTY_GROUP_FORM = { name: "", description: "", memberIds: [] as string[] };
const EMPTY_TRANSFER = { branchId: "" };

interface UseMembersOptions {
  /** Only fetch when the role may read the workforce directory. */
  enabled: boolean;
  /** Groups are their own module (member_groups read), separate from the directory. */
  groupsEnabled: boolean;
  branches: BranchItem[];
  departments: DepartmentItem[];
  designations: DesignationItem[];
  /** Header branch filter ("ALL", or a branch name/id). */
  selectedBranch: string;
  searchQuery: string;
  onSelectBranch: (branch: string) => void;
  onSearchChange: (query: string) => void;
}

/**
 * Members and member groups: cached server state, the local filters of the
 * Members screen, and the register / transfer / terminate / group dialogs.
 */
export function useMembers({
  enabled,
  groupsEnabled,
  branches,
  departments,
  selectedBranch,
  searchQuery,
  onSelectBranch,
  onSearchChange,
}: UseMembersOptions) {
  const queryClient = useQueryClient();
  const rules = useMemberRules(enabled);

  const groupsQuery = useQuery({
    queryKey: membersKeys.groups,
    queryFn: membersApi.getGroups,
    enabled: groupsEnabled,
  });

  // Local filters of the Members screen (declared early: they drive the server query)
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(MEMBERS_PAGE_SIZE);
  const [idText, setIdText] = useState("");

  // Keep the screen branch filter in sync with the header branch switcher.
  useEffect(() => {
    setBranchFilter(selectedBranch);
  }, [selectedBranch]);

  const debouncedSearch = useDebouncedValue(searchText.trim() || searchQuery.trim());
  const debouncedId = useDebouncedValue(idText.trim());
  const targetBranch = branchFilter !== "ALL" ? branchFilter : selectedBranch;
  const branchId = useMemo(() => {
    if (targetBranch === "ALL") return undefined;
    return branches.find(
      (b) => b.id === targetBranch || b.name.toLowerCase() === targetBranch.toLowerCase(),
    )?.id;
  }, [targetBranch, branches]);
  const status = statusFilter === "ALL" ? undefined : statusFilter;

  // A new filter always starts from the first page.
  useEffect(() => {
    setPage(1);
  }, [branchId, status, debouncedSearch, debouncedId, pageSize]);

  const listParams = {
    branchId,
    status,
    search: debouncedSearch || undefined,
    identity: debouncedId || undefined,
    page,
    pageSize,
  };
  const membersQuery = useQuery({
    queryKey: [...membersKeys.members, listParams],
    queryFn: () => membersApi.getMembers(listParams),
    enabled,
    placeholderData: keepPreviousData,
  });
  const optionsQuery = useQuery({
    queryKey: membersKeys.options,
    queryFn: membersApi.getMemberOptions,
    enabled,
  });

  const loadError = membersQuery.error || groupsQuery.error || optionsQuery.error;
  useEffect(() => {
    if (loadError) toast.error(errorMessage(loadError, tr("Failed to load members.")));
  }, [loadError]);

  const pageItems = useMemo<MemberRecord[]>(
    () => membersQuery.data?.items ?? [],
    [membersQuery.data],
  );
  const total = membersQuery.data?.total ?? 0;

  /** Every member (capped), for pickers and cross-references. */
  const members = useMemo<MemberRecord[]>(
    () => optionsQuery.data ?? [],
    [optionsQuery.data],
  );
  const groups = useMemo<MemberGroupRecord[]>(() => groupsQuery.data ?? [], [groupsQuery.data]);

  const refreshMembers = () => {
    queryClient.invalidateQueries({ queryKey: membersKeys.members });
    queryClient.invalidateQueries({ queryKey: membersKeys.options });
    queryClient.invalidateQueries({ queryKey: membersKeys.detail });
  };
  const refreshGroups = () => queryClient.invalidateQueries({ queryKey: membersKeys.groups });

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.description && g.description.toLowerCase().includes(q)) ||
        g.members?.some(
          (m) => m.firstName.toLowerCase().includes(q) || m.memberCode.toLowerCase().includes(q),
        ),
    );
  }, [groups, searchQuery]);

  // ----- Register member -----
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const pendingAction = useUiStore((s) => s.pendingAction);
  useEffect(() => {
    if (pendingAction !== "register-member") return;
    useUiStore.getState().setPendingAction(null);
    setIsRegisterOpen(true);
  }, [pendingAction]);
  const [registerForm, setRegisterForm] = useState(emptyMemberForm);
  const [registerPhoto, setRegisterPhoto] = useState<Blob | null>(null);
  const [registerSale, setRegisterSale] = useState<FirstSale>(EMPTY_SALE);
  const registerMutation = useMutation({
    // The photo goes up right after the member exists; a failed upload never undoes the registration.
    mutationFn: async (payload: Parameters<typeof membersApi.createMember>[0]) => {
      const created = await membersApi.createMember(payload);
      let photoFailed = false;
      if (registerPhoto) await membersApi.uploadPhoto(created.id, registerPhoto).catch(() => (photoFailed = true));
      // The membership is sold after the member exists; a refusal never undoes the registration.
      let saleError = "";
      let soldId = "";
      if (registerSale) {
        await membershipsApi
          .create({ ...registerSale, memberId: created.id })
          .then((sold) => (soldId = sold.id))
          .catch((err) => (saleError = errorMessage(err, tr("Could not save the membership."))));
      }
      return { created, photoFailed, saleError, soldId };
    },
    onSuccess: ({ created, photoFailed, saleError, soldId }) => {
      const registered = tr("Member {firstName} ({memberCode}) registered!", { firstName: created.first_name, memberCode: created.member_code });
      if (soldId) receiptToast(registered, soldId);
      else toast.success(registered);
      if (photoFailed) toast.warning(tr("The photo could not be uploaded."));
      if (saleError) toast.error(tr("The member was saved, but not the membership: {reason}", { reason: saleError }));
      queryClient.invalidateQueries({ queryKey: ["memberships"] });
      setIsRegisterOpen(false);
      setRegisterSale(EMPTY_SALE);
      setRegisterForm(emptyMemberForm());
      setRegisterPhoto(null);
      refreshMembers();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to register member."))),
  });
  const submitRegister = (e: FormEvent) => {
    e.preventDefault();
    // With automatic numbering the server makes the member number; the User ID is still typed.
    if ((!rules.autoMemberCode && !registerForm.memberCode.trim()) || !registerForm.devicePin.trim() || !registerForm.firstName.trim()) {
      toast.error(tr("User ID and First Name are required"));
      return;
    }
    if (rules.requireMobile && !registerForm.mobile.trim()) {
      toast.error(tr("The mobile number is required."));
      return;
    }
    if (rules.requireReferenceNo && !registerForm.referenceNo.trim()) {
      toast.error(tr("The reference number is required."));
      return;
    }
    if (!registerForm.branchId) {
      toast.error(tr("Branch is required"));
      return;
    }
    registerMutation.mutate({
      ...registerForm,
      memberCode: rules.autoMemberCode ? undefined : registerForm.memberCode,
      joinDate: registerForm.joinDate || undefined,
    });
  };

  // ----- Edit member -----
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editing, setEditing] = useState<MemberRecord | null>(null);
  const [editForm, setEditForm] = useState<EditMemberValues>(() => editFormOf(null));
  const [editPhoto, setEditPhoto] = useState<Blob | null>(null);
  const [removeEditPhoto, setRemoveEditPhoto] = useState(false);
  const editMutation = useMutation({
    mutationFn: async (vars: { id: string; values: EditMemberValues }) => {
      const { joinDate, mobile, referenceNo, ...rest } = vars.values;
      // The gym's required / unique rules apply to a field only when it is changed here.
      const changedContact = {
        ...(mobile !== (editing?.mobile ?? "") ? { mobile } : {}),
        ...(referenceNo !== (editing?.referenceNo ?? "") ? { referenceNo } : {}),
      };
      await membersApi.updateMember(vars.id, {
        ...rest,
        ...changedContact,
        joinDate: joinDate || undefined,
      });
      // The details are saved first; a failed photo change never undoes them.
      let photoFailed = false;
      if (editPhoto) await membersApi.uploadPhoto(vars.id, editPhoto).catch(() => (photoFailed = true));
      else if (removeEditPhoto) await membersApi.deletePhoto(vars.id).catch(() => (photoFailed = true));
      return { photoFailed };
    },
    onSuccess: ({ photoFailed }) => {
      toast.success(tr("Member updated."));
      if (photoFailed) toast.warning(tr("The photo could not be changed."));
      setIsEditOpen(false);
      refreshMembers();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to update member."))),
  });
  const openEdit = (emp: MemberRecord) => {
    setEditing(emp);
    setEditForm(editFormOf(emp));
    setEditPhoto(null);
    setRemoveEditPhoto(false);
    setIsEditOpen(true);
  };
  const submitEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editForm.firstName.trim()) {
      toast.error(tr("First name is required"));
      return;
    }
    editMutation.mutate({ id: editing.id, values: editForm });
  };

  // ----- Delete member -----
  const [deleting, setDeleting] = useState<MemberRecord | null>(null);
  const deleteMutation = useMutation({
    mutationFn: (id: string) => membersApi.deleteMember(id),
    onSuccess: (res) => {
      toast.success(res.message);
      setDeleting(null);
      refreshMembers();
    },
    // The server explains why (history, linked login); keep the dialog open so the reason stays visible.
    onError: (err) => toast.error(errorMessage(err, tr("Could not delete the member."))),
  });

  // ----- Transfer member -----
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [transferring, setTransferring] = useState<MemberRecord | null>(null);
  const [transferForm, setTransferForm] = useState(EMPTY_TRANSFER);
  const transferMutation = useMutation({
    mutationFn: (vars: { id: string; data: typeof EMPTY_TRANSFER }) =>
      membersApi.updateMember(vars.id, {
        // No department is sent: the member goes to the new branch's Unassigned department.
        branchId: vars.data.branchId,
      }),
    onSuccess: () => {
      toast.success(tr("Member transferred successfully. Historical attendance preserved."));
      setIsTransferOpen(false);
      refreshMembers();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to transfer member."))),
  });
  const openTransfer = (emp: MemberRecord) => {
    setTransferring(emp);
    setTransferForm({ branchId: emp.branchId });
    setIsTransferOpen(true);
  };
  const submitTransfer = (e: FormEvent) => {
    e.preventDefault();
    if (!transferring || !transferForm.branchId || transferForm.branchId === transferring.branchId) return;
    transferMutation.mutate({ id: transferring.id, data: transferForm });
  };

  // ----- Terminate / reactivate member -----
  const [isTerminateOpen, setIsTerminateOpen] = useState(false);
  const [terminating, setTerminating] = useState<MemberRecord | null>(null);
  const [endDate, setEndDate] = useState(today);
  const terminateMutation = useMutation({
    mutationFn: (vars: { id: string; endDate: string }) =>
      membersApi.updateMember(vars.id, { status: "TERMINATED", endDate: vars.endDate }),
    onSuccess: () => {
      toast.warning(tr("Member terminated. User ID released."));
      setIsTerminateOpen(false);
      refreshMembers();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to terminate member."))),
  });
  const openTerminate = (emp: MemberRecord) => {
    setTerminating(emp);
    setEndDate(today());
    setIsTerminateOpen(true);
  };
  const submitTerminate = (e: FormEvent) => {
    e.preventDefault();
    if (!terminating || !endDate) return;
    terminateMutation.mutate({ id: terminating.id, endDate });
  };

  const reactivateMutation = useMutation({
    mutationFn: (emp: MemberRecord) =>
      membersApi.updateMember(emp.id, { status: "ACTIVE", endDate: null }),
    onSuccess: (_res, emp) => {
      toast.success(tr("Member {firstName} reactivated to ACTIVE!", { firstName: emp.firstName }));
      refreshMembers();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to reactivate member."))),
  });

  // ----- Biometrics modal -----
  const [bioMember, setBioMember] = useState<MemberRecord | null>(null);
  const openBio = (emp: MemberRecord) => setBioMember(emp);

  // ----- Create / edit group -----
  const [isGroupOpen, setIsGroupOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupForm, setGroupForm] = useState(EMPTY_GROUP_FORM);
  const groupMutation = useMutation({
    mutationFn: (data: typeof EMPTY_GROUP_FORM) =>
      editingGroupId
        ? membersApi.updateGroup(editingGroupId, data)
        : membersApi.createGroup(data),
    onSuccess: (_res, data) => {
      toast.success(tr("Group \"{name}\" {v}!", { name: data.name, v: editingGroupId ? tr("updated") : tr("created") }));
      setIsGroupOpen(false);
      refreshGroups();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to save group."))),
  });
  const openCreateGroup = () => {
    setEditingGroupId(null);
    setGroupForm(EMPTY_GROUP_FORM);
    setIsGroupOpen(true);
  };
  const openEditGroup = (grp: MemberGroupRecord) => {
    setEditingGroupId(grp.id);
    setGroupForm({
      name: grp.name,
      description: grp.description || "",
      memberIds: grp.members?.map((m) => m.memberId) || [],
    });
    setIsGroupOpen(true);
  };
  const submitGroup = (e: FormEvent) => {
    e.preventDefault();
    if (!groupForm.name.trim()) return;
    groupMutation.mutate(groupForm);
  };

  const deleteGroupMutation = useMutation({
    mutationFn: (vars: { id: string; name: string }) => membersApi.deleteGroup(vars.id),
    onSuccess: (_res, vars) => {
      toast.info(tr("Group \"{name}\" removed", { name: vars.name }));
      refreshGroups();
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to delete group."))),
  });

  return {
    /** Every member (capped at 1000) for pickers. */
    members,
    /** Total members matching the current filters (all pages). */
    total,
    groups,
    filteredGroups,
    /** Opens the edit form for a member known only by id (the front desk card). */
    openEditById: (id: string) =>
      membersApi
        .getMemberById(id)
        .then(openEdit)
        .catch((err) => toast.error(errorMessage(err, tr("Could not open the member.")))),
    openRegister: () => {
      setRegisterPhoto(null);
      setIsRegisterOpen(true);
    },
    openCreateGroup,
    /** Props for <MembersView />. */
    membersView: {
      members: pageItems,
      isLoading: membersQuery.isLoading,
      pagination: {
        page,
        pageSize,
        total,
        onPageChange: setPage,
        pageSizeOptions: MEMBERS_PAGE_SIZES,
        onPageSizeChange: setPageSize,
        jump: true,
      },
      idText,
      onIdTextChange: setIdText,
      branchesList: branches,
      branchFilter,
      onBranchFilterChange: (branch: string) => {
        setBranchFilter(branch);
        onSelectBranch(branch);
      },
      statusFilter,
      onStatusFilterChange: setStatusFilter,
      searchText,
      onSearchTextChange: setSearchText,
      onExport: () =>
        membersApi
          .exportExcel({ branchId, status, search: debouncedSearch || undefined, identity: debouncedId || undefined })
          .catch((err) => toast.error(errorMessage(err, tr("Could not export.")))),
      onResetFilters: () => {
        setBranchFilter("ALL");
        onSelectBranch("ALL");
        setStatusFilter("ALL");
        setSearchText("");
        setIdText("");
        onSearchChange("");
      },
      onOpenEdit: openEdit,
      onRequestDelete: setDeleting,
      onOpenTransfer: openTransfer,
      onOpenTerminate: openTerminate,
      onReactivate: (emp: MemberRecord) => reactivateMutation.mutate(emp),
      onOpenBio: openBio,
    },
    /** Props for <MemberGroupsView />. */
    groupsView: {
      groups: filteredGroups,
      onEditGroup: openEditGroup,
      onDeleteGroup: (id: string, name: string) => deleteGroupMutation.mutate({ id, name }),
    },
    /** Props for <RegisterMemberModal />. */
    registerModal: {
      open: isRegisterOpen,
      onOpenChange: setIsRegisterOpen,
      memberData: registerForm,
      onDataChange: setRegisterForm,
      photo: registerPhoto,
      onPhotoChange: setRegisterPhoto,
      sale: registerSale,
      onSaleChange: setRegisterSale,
      branchesList: branches,
      onSubmit: submitRegister,
      isLoading: registerMutation.isPending,
    },
    /** Props for <DeleteMemberModal />. */
    deleteModal: {
      member: deleting,
      onClose: () => setDeleting(null),
      onConfirm: () => deleting && deleteMutation.mutate(deleting.id),
      isLoading: deleteMutation.isPending,
    },
    /** Props for <EditMemberModal />. */
    editModal: {
      open: isEditOpen,
      onOpenChange: setIsEditOpen,
      member: editing,
      values: editForm,
      onValuesChange: setEditForm,
      photo: editPhoto,
      onPhotoChange: setEditPhoto,
      removePhoto: removeEditPhoto,
      onRemovePhoto: setRemoveEditPhoto,
      onSubmit: submitEdit,
      isLoading: editMutation.isPending,
    },
    /** Props for <TransferMemberModal />. */
    transferModal: {
      open: isTransferOpen,
      onOpenChange: setIsTransferOpen,
      member: transferring,
      transferData: transferForm,
      onDataChange: setTransferForm,
      branchesList: branches,
      onSubmit: submitTransfer,
      isLoading: transferMutation.isPending,
    },
    /** Props for <TerminateMemberModal />. */
    terminateModal: {
      open: isTerminateOpen,
      onOpenChange: setIsTerminateOpen,
      member: terminating,
      endDate,
      onEndDateChange: setEndDate,
      onSubmit: submitTerminate,
      isLoading: terminateMutation.isPending,
    },
    /** Props for <CreateGroupModal />. */
    groupModal: {
      open: isGroupOpen,
      onOpenChange: setIsGroupOpen,
      groupData: groupForm,
      onDataChange: setGroupForm,
      membersList: members,
      onSubmit: submitGroup,
      isLoading: groupMutation.isPending,
      isEdit: editingGroupId !== null,
    },
    /** Props for <MemberBioModal />. */
    bioModal: {
      member: bioMember,
      onClose: () => setBioMember(null),
    },
  };
}
