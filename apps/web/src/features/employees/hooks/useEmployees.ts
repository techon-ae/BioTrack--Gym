import { useEffect, useMemo, useState, type FormEvent } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import type { EmployeeGroupRecord, EmployeeRecord } from "@biometric/shared";
import { errorMessage } from "@/lib/error-message";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { EMPLOYEES_PAGE_SIZE, employeesApi } from "../services/employees.service";
import type {
  BranchItem,
  DepartmentItem,
  DesignationItem,
} from "../../organization/services/organization.service";
import { localToday } from "@/lib/local-date";
import type { EditEmployeeValues } from "../components/EditEmployeeModal";

export const employeesKeys = {
  employees: ["employees", "list"] as const,
  options: ["employees", "options"] as const,
  detail: ["employees", "detail"] as const,
  groups: ["employees", "groups"] as const,
};

const today = localToday;

const emptyEmployeeForm = () => ({
  employeeCode: "",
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
  devicePrivilege: "USER",
  branchId: "",
  departmentId: "",
  designationId: "",
  joinDate: today(),
  status: "ACTIVE" as "ACTIVE" | "INACTIVE",
});

/** The edit form's starting values: the employee as saved (empty strings for blanks). */
const editFormOf = (emp: EmployeeRecord | null): EditEmployeeValues => ({
  firstName: emp?.firstName ?? "",
  lastName: emp?.lastName ?? "",
  email: emp?.email ?? "",
  phone: emp?.phone ?? "",
  mobile: emp?.mobile ?? "",
  gender: emp?.gender ?? "",
  birthDate: emp?.birthDate ?? "",
  passportNo: emp?.passportNo ?? "",
  cardNo: emp?.cardNo ?? "",
  devicePrivilege: emp?.devicePrivilege ?? "USER",
  designationId: emp?.designationId ?? "",
  joinDate: emp?.joinDate ?? "",
});

const EMPTY_GROUP_FORM = { name: "", description: "", memberIds: [] as string[] };
const EMPTY_TRANSFER = { branchId: "", departmentId: "", designationId: "" };

interface UseEmployeesOptions {
  /** Only fetch when the role may read the workforce directory. */
  enabled: boolean;
  /** Groups are their own module (employee_groups read), separate from the directory. */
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
 * Employees and employee groups: cached server state, the local filters of the
 * Employees screen, and the register / transfer / terminate / group dialogs.
 */
export function useEmployees({
  enabled,
  groupsEnabled,
  branches,
  departments,
  designations,
  selectedBranch,
  searchQuery,
  onSelectBranch,
  onSearchChange,
}: UseEmployeesOptions) {
  const queryClient = useQueryClient();

  const groupsQuery = useQuery({
    queryKey: employeesKeys.groups,
    queryFn: employeesApi.getGroups,
    enabled: groupsEnabled,
  });

  // Local filters of the Employees screen (declared early: they drive the server query)
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);

  // Keep the screen branch filter in sync with the header branch switcher.
  useEffect(() => {
    setBranchFilter(selectedBranch);
  }, [selectedBranch]);

  const debouncedSearch = useDebouncedValue(searchText.trim() || searchQuery.trim());
  const targetBranch = branchFilter !== "ALL" ? branchFilter : selectedBranch;
  const branchId = useMemo(() => {
    if (targetBranch === "ALL") return undefined;
    return branches.find(
      (b) => b.id === targetBranch || b.name.toLowerCase() === targetBranch.toLowerCase(),
    )?.id;
  }, [targetBranch, branches]);
  const departmentId = useMemo(() => {
    if (deptFilter === "ALL") return undefined;
    return departments.find(
      (d) => d.id === deptFilter || d.name.toLowerCase() === deptFilter.toLowerCase(),
    )?.id;
  }, [deptFilter, departments]);
  const status = statusFilter === "ALL" ? undefined : statusFilter;

  // A new filter always starts from the first page.
  useEffect(() => {
    setPage(1);
  }, [branchId, departmentId, status, debouncedSearch]);

  const listParams = {
    branchId,
    departmentId,
    status,
    search: debouncedSearch || undefined,
    page,
    pageSize: EMPLOYEES_PAGE_SIZE,
  };
  const employeesQuery = useQuery({
    queryKey: [...employeesKeys.employees, listParams],
    queryFn: () => employeesApi.getEmployees(listParams),
    enabled,
    placeholderData: keepPreviousData,
  });
  const optionsQuery = useQuery({
    queryKey: employeesKeys.options,
    queryFn: employeesApi.getEmployeeOptions,
    enabled,
  });

  const loadError = employeesQuery.error || groupsQuery.error || optionsQuery.error;
  useEffect(() => {
    if (loadError) toast.error(errorMessage(loadError, "Failed to load employees."));
  }, [loadError]);

  const pageItems = useMemo<EmployeeRecord[]>(
    () => employeesQuery.data?.items ?? [],
    [employeesQuery.data],
  );
  const total = employeesQuery.data?.total ?? 0;

  // Today's shift of the people on this page. Shown beside them, so a failure just leaves the column empty.
  const pageIds = useMemo(() => pageItems.map((e) => e.id), [pageItems]);
  const shiftsQuery = useQuery({
    queryKey: ["shifts", "today", pageIds],
    queryFn: () => employeesApi.getTodayShifts(pageIds),
    enabled: enabled && pageIds.length > 0,
    staleTime: 60_000,
  });
  const shiftsByEmployee = useMemo(() => new Map((shiftsQuery.data ?? []).map((s) => [s.employeeId, s])), [shiftsQuery.data]);
  /** Every employee (capped), for pickers and cross-references. */
  const employees = useMemo<EmployeeRecord[]>(
    () => optionsQuery.data ?? [],
    [optionsQuery.data],
  );
  const groups = useMemo<EmployeeGroupRecord[]>(() => groupsQuery.data ?? [], [groupsQuery.data]);

  const refreshEmployees = () => {
    queryClient.invalidateQueries({ queryKey: employeesKeys.employees });
    queryClient.invalidateQueries({ queryKey: employeesKeys.options });
    queryClient.invalidateQueries({ queryKey: employeesKeys.detail });
  };
  const refreshGroups = () => queryClient.invalidateQueries({ queryKey: employeesKeys.groups });

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.description && g.description.toLowerCase().includes(q)) ||
        g.members?.some(
          (m) => m.firstName.toLowerCase().includes(q) || m.employeeCode.toLowerCase().includes(q),
        ),
    );
  }, [groups, searchQuery]);

  // ----- Register employee -----
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [registerForm, setRegisterForm] = useState(emptyEmployeeForm);
  const [registerPhoto, setRegisterPhoto] = useState<Blob | null>(null);
  const registerMutation = useMutation({
    // The photo goes up right after the employee exists; a failed upload never undoes the registration.
    mutationFn: async (payload: Parameters<typeof employeesApi.createEmployee>[0]) => {
      const created = await employeesApi.createEmployee(payload);
      let photoFailed = false;
      if (registerPhoto) await employeesApi.uploadPhoto(created.id, registerPhoto).catch(() => (photoFailed = true));
      return { created, photoFailed };
    },
    onSuccess: ({ created, photoFailed }) => {
      toast.success(`Employee ${created.firstName} (${created.employeeCode}) registered!`);
      if (photoFailed) toast.warning("The photo could not be uploaded.");
      setIsRegisterOpen(false);
      setRegisterForm(emptyEmployeeForm());
      setRegisterPhoto(null);
      refreshEmployees();
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to register employee.")),
  });
  const submitRegister = (e: FormEvent) => {
    e.preventDefault();
    if (
      !registerForm.employeeCode.trim() ||
      !registerForm.devicePin.trim() ||
      !registerForm.firstName.trim()
    ) {
      toast.error("User ID and First Name are required");
      return;
    }
    if (!registerForm.branchId || !registerForm.departmentId) {
      toast.error("Branch and Department are required");
      return;
    }
    registerMutation.mutate({
      ...registerForm,
      designationId: registerForm.designationId || undefined,
      joinDate: registerForm.joinDate || undefined,
    });
  };

  // ----- Edit employee -----
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeRecord | null>(null);
  const [editForm, setEditForm] = useState<EditEmployeeValues>(() => editFormOf(null));
  const [editPhoto, setEditPhoto] = useState<Blob | null>(null);
  const [removeEditPhoto, setRemoveEditPhoto] = useState(false);
  const editMutation = useMutation({
    mutationFn: async (vars: { id: string; values: EditEmployeeValues }) => {
      const { designationId, joinDate, ...rest } = vars.values;
      await employeesApi.updateEmployee(vars.id, {
        ...rest,
        designationId: designationId || null,
        joinDate: joinDate || undefined,
      });
      // The details are saved first; a failed photo change never undoes them.
      let photoFailed = false;
      if (editPhoto) await employeesApi.uploadPhoto(vars.id, editPhoto).catch(() => (photoFailed = true));
      else if (removeEditPhoto) await employeesApi.deletePhoto(vars.id).catch(() => (photoFailed = true));
      return { photoFailed };
    },
    onSuccess: ({ photoFailed }) => {
      toast.success("Employee updated.");
      if (photoFailed) toast.warning("The photo could not be changed.");
      setIsEditOpen(false);
      refreshEmployees();
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to update employee.")),
  });
  const openEdit = (emp: EmployeeRecord) => {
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
      toast.error("First name is required");
      return;
    }
    editMutation.mutate({ id: editing.id, values: editForm });
  };

  // ----- Delete employee -----
  const [deleting, setDeleting] = useState<EmployeeRecord | null>(null);
  const deleteMutation = useMutation({
    mutationFn: (id: string) => employeesApi.deleteEmployee(id),
    onSuccess: (res) => {
      toast.success(res.message);
      setDeleting(null);
      refreshEmployees();
    },
    // The server explains why (history, linked login); keep the dialog open so the reason stays visible.
    onError: (err) => toast.error(errorMessage(err, "Could not delete the employee.")),
  });

  // ----- Transfer employee -----
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [transferring, setTransferring] = useState<EmployeeRecord | null>(null);
  const [transferForm, setTransferForm] = useState(EMPTY_TRANSFER);
  const transferMutation = useMutation({
    mutationFn: (vars: { id: string; data: typeof EMPTY_TRANSFER }) =>
      employeesApi.updateEmployee(vars.id, {
        branchId: vars.data.branchId,
        departmentId: vars.data.departmentId,
        designationId: vars.data.designationId || null,
      }),
    onSuccess: () => {
      toast.success("Employee transferred successfully. Historical attendance preserved.");
      setIsTransferOpen(false);
      refreshEmployees();
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to transfer employee.")),
  });
  const openTransfer = (emp: EmployeeRecord) => {
    setTransferring(emp);
    setTransferForm({
      branchId: emp.branchId,
      departmentId: emp.departmentId,
      designationId: emp.designationId || "",
    });
    setIsTransferOpen(true);
  };
  const submitTransfer = (e: FormEvent) => {
    e.preventDefault();
    if (!transferring || !transferForm.branchId || !transferForm.departmentId) return;
    transferMutation.mutate({ id: transferring.id, data: transferForm });
  };

  // ----- Terminate / reactivate employee -----
  const [isTerminateOpen, setIsTerminateOpen] = useState(false);
  const [terminating, setTerminating] = useState<EmployeeRecord | null>(null);
  const [endDate, setEndDate] = useState(today);
  const terminateMutation = useMutation({
    mutationFn: (vars: { id: string; endDate: string }) =>
      employeesApi.updateEmployee(vars.id, { status: "TERMINATED", endDate: vars.endDate }),
    onSuccess: () => {
      toast.warning("Employee terminated. User ID released.");
      setIsTerminateOpen(false);
      refreshEmployees();
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to terminate employee.")),
  });
  const openTerminate = (emp: EmployeeRecord) => {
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
    mutationFn: (emp: EmployeeRecord) =>
      employeesApi.updateEmployee(emp.id, { status: "ACTIVE", endDate: null }),
    onSuccess: (_res, emp) => {
      toast.success(`Employee ${emp.firstName} reactivated to ACTIVE!`);
      refreshEmployees();
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to reactivate employee.")),
  });

  // ----- Create / edit group -----
  const [isGroupOpen, setIsGroupOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupForm, setGroupForm] = useState(EMPTY_GROUP_FORM);
  const groupMutation = useMutation({
    mutationFn: (data: typeof EMPTY_GROUP_FORM) =>
      editingGroupId
        ? employeesApi.updateGroup(editingGroupId, data)
        : employeesApi.createGroup(data),
    onSuccess: (_res, data) => {
      toast.success(`Group "${data.name}" ${editingGroupId ? "updated" : "created"}!`);
      setIsGroupOpen(false);
      refreshGroups();
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to save group.")),
  });
  const openCreateGroup = () => {
    setEditingGroupId(null);
    setGroupForm(EMPTY_GROUP_FORM);
    setIsGroupOpen(true);
  };
  const openEditGroup = (grp: EmployeeGroupRecord) => {
    setEditingGroupId(grp.id);
    setGroupForm({
      name: grp.name,
      description: grp.description || "",
      memberIds: grp.members?.map((m) => m.employeeId) || [],
    });
    setIsGroupOpen(true);
  };
  const submitGroup = (e: FormEvent) => {
    e.preventDefault();
    if (!groupForm.name.trim()) return;
    groupMutation.mutate(groupForm);
  };

  const deleteGroupMutation = useMutation({
    mutationFn: (vars: { id: string; name: string }) => employeesApi.deleteGroup(vars.id),
    onSuccess: (_res, vars) => {
      toast.info(`Group "${vars.name}" removed`);
      refreshGroups();
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to delete group.")),
  });

  return {
    /** Every employee (capped at 1000) for pickers. */
    employees,
    /** Total employees matching the current filters (all pages). */
    total,
    groups,
    filteredGroups,
    openRegister: () => {
      setRegisterPhoto(null);
      setIsRegisterOpen(true);
    },
    openCreateGroup,
    /** Props for <EmployeesView />. */
    employeesView: {
      employees: pageItems,
      isLoading: employeesQuery.isLoading,
      shiftsByEmployee,
      pagination: {
        page,
        pageSize: EMPLOYEES_PAGE_SIZE,
        total,
        onPageChange: setPage,
      },
      branchesList: branches,
      departmentsList: departments,
      branchFilter,
      onBranchFilterChange: (branch: string) => {
        setBranchFilter(branch);
        onSelectBranch(branch);
      },
      deptFilter,
      onDeptFilterChange: setDeptFilter,
      statusFilter,
      onStatusFilterChange: setStatusFilter,
      searchText,
      onSearchTextChange: setSearchText,
      onResetFilters: () => {
        setBranchFilter("ALL");
        onSelectBranch("ALL");
        setDeptFilter("ALL");
        setStatusFilter("ALL");
        setSearchText("");
        onSearchChange("");
      },
      onOpenEdit: openEdit,
      onRequestDelete: setDeleting,
      onOpenTransfer: openTransfer,
      onOpenTerminate: openTerminate,
      onReactivate: (emp: EmployeeRecord) => reactivateMutation.mutate(emp),
    },
    /** Props for <EmployeeGroupsView />. */
    groupsView: {
      groups: filteredGroups,
      onEditGroup: openEditGroup,
      onDeleteGroup: (id: string, name: string) => deleteGroupMutation.mutate({ id, name }),
    },
    /** Props for <RegisterEmployeeModal />. */
    registerModal: {
      open: isRegisterOpen,
      onOpenChange: setIsRegisterOpen,
      employeeData: registerForm,
      onDataChange: setRegisterForm,
      photo: registerPhoto,
      onPhotoChange: setRegisterPhoto,
      branchesList: branches,
      departmentsList: departments,
      designationsList: designations,
      onSubmit: submitRegister,
      isLoading: registerMutation.isPending,
    },
    /** Props for <DeleteEmployeeModal />. */
    deleteModal: {
      employee: deleting,
      onClose: () => setDeleting(null),
      onConfirm: () => deleting && deleteMutation.mutate(deleting.id),
      isLoading: deleteMutation.isPending,
    },
    /** Props for <EditEmployeeModal />. */
    editModal: {
      open: isEditOpen,
      onOpenChange: setIsEditOpen,
      employee: editing,
      values: editForm,
      onValuesChange: setEditForm,
      photo: editPhoto,
      onPhotoChange: setEditPhoto,
      removePhoto: removeEditPhoto,
      onRemovePhoto: setRemoveEditPhoto,
      designationsList: designations,
      onSubmit: submitEdit,
      isLoading: editMutation.isPending,
    },
    /** Props for <TransferEmployeeModal />. */
    transferModal: {
      open: isTransferOpen,
      onOpenChange: setIsTransferOpen,
      employee: transferring,
      transferData: transferForm,
      onDataChange: setTransferForm,
      branchesList: branches,
      departmentsList: departments,
      designationsList: designations,
      onSubmit: submitTransfer,
      isLoading: transferMutation.isPending,
    },
    /** Props for <TerminateEmployeeModal />. */
    terminateModal: {
      open: isTerminateOpen,
      onOpenChange: setIsTerminateOpen,
      employee: terminating,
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
      employeesList: employees,
      onSubmit: submitGroup,
      isLoading: groupMutation.isPending,
      isEdit: editingGroupId !== null,
    },
  };
}
