import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import {
  organizationApi,
  type BranchItem,
  type DepartmentItem,
  type DesignationItem,
} from "../services/organization.service";
import { tr } from "@/i18n";

export const organizationKeys = {
  all: ["organization"] as const,
  branches: ["organization", "branches"] as const,
  departments: ["organization", "departments"] as const,
  designations: ["organization", "designations"] as const,
};

const EMPTY_BRANCH_FORM = { name: "", email: "", password: "" };
const EMPTY_DEPT_FORM = { name: "", branchId: "" };
const EMPTY_DESIG_FORM = {
  name: "",
  departmentIds: [] as string[],
  branchIds: [] as string[],
};

interface UseOrganizationOptions {
  /** Header branch filter: "ALL", or a branch name/id. */
  selectedBranch: string;
  searchQuery: string;
  /** Only load the lists the person may read (a plain Member reads none). */
  canRead?: { branches: boolean; departments: boolean; designations: boolean };
}

/**
 * Branches, departments and designations: cached server state, header
 * branch/search filtering, and the three "create" dialogs.
 */
export function useOrganization({ selectedBranch, searchQuery, canRead }: UseOrganizationOptions) {
  const queryClient = useQueryClient();

  const branchesQuery = useQuery({
    queryKey: organizationKeys.branches,
    queryFn: organizationApi.getBranches,
    enabled: canRead?.branches ?? true,
  });
  const departmentsQuery = useQuery({
    queryKey: organizationKeys.departments,
    queryFn: organizationApi.getDepartments,
    enabled: canRead?.departments ?? true,
  });
  const designationsQuery = useQuery({
    queryKey: organizationKeys.designations,
    queryFn: organizationApi.getDesignations,
    enabled: canRead?.designations ?? true,
  });

  const loadError =
    branchesQuery.error || departmentsQuery.error || designationsQuery.error;
  useEffect(() => {
    if (loadError) toast.error(errorMessage(loadError, tr("Failed to load organization structure.")));
  }, [loadError]);

  const branches = useMemo<BranchItem[]>(() => branchesQuery.data ?? [], [branchesQuery.data]);
  const departments = useMemo<DepartmentItem[]>(
    () => departmentsQuery.data ?? [],
    [departmentsQuery.data],
  );
  const designations = useMemo<DesignationItem[]>(
    () => designationsQuery.data ?? [],
    [designationsQuery.data],
  );

  /** Branch picked in the header, or null for "ALL". */
  const activeBranch = useMemo(() => {
    if (selectedBranch === "ALL") return null;
    return (
      branches.find(
        (b) => b.name.toLowerCase() === selectedBranch.toLowerCase() || b.id === selectedBranch,
      ) || null
    );
  }, [selectedBranch, branches]);

  const query = searchQuery.trim().toLowerCase();

  const filteredBranches = useMemo(() => {
    let list = branches;
    if (selectedBranch !== "ALL" && activeBranch) {
      list = list.filter((b) => b.id === activeBranch.id);
    }
    if (query) {
      list = list.filter(
        (b) =>
          b.name.toLowerCase().includes(query) ||
          b.timezone.toLowerCase().includes(query) ||
          b.id.toLowerCase().includes(query),
      );
    }
    return list;
  }, [branches, selectedBranch, activeBranch, query]);

  const filteredDepartments = useMemo(() => {
    let list = departments;
    if (selectedBranch !== "ALL" && activeBranch) {
      list = list.filter(
        (d) =>
          d.branchId === activeBranch.id ||
          d.branchName.toLowerCase() === activeBranch.name.toLowerCase(),
      );
    }
    if (query) {
      list = list.filter(
        (d) =>
          d.name.toLowerCase().includes(query) ||
          d.branchName.toLowerCase().includes(query) ||
          d.id.toLowerCase().includes(query),
      );
    }
    return list;
  }, [departments, selectedBranch, activeBranch, query]);

  const filteredDesignations = useMemo(() => {
    if (!query) return designations;
    return designations.filter(
      (des) => des.name.toLowerCase().includes(query) || des.id.toLowerCase().includes(query),
    );
  }, [designations, query]);

  // ----- Create branch -----
  const [isBranchOpen, setIsBranchOpen] = useState(false);
  const [branchForm, setBranchForm] = useState(EMPTY_BRANCH_FORM);
  const branchMutation = useMutation({
    mutationFn: organizationApi.createBranch,
    onSuccess: (res) => {
      toast.success(res.message);
      setIsBranchOpen(false);
      setBranchForm(EMPTY_BRANCH_FORM);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to create branch."))),
  });
  const submitBranch = (e: FormEvent) => {
    e.preventDefault();
    if (!branchForm.name.trim() || !branchForm.email.trim() || !branchForm.password) {
      toast.error(tr("Please fill in all branch and administrator fields."));
      return;
    }
    branchMutation.mutate(branchForm);
  };

  // ----- Create department -----
  const [isDeptOpen, setIsDeptOpen] = useState(false);
  const [deptForm, setDeptForm] = useState(EMPTY_DEPT_FORM);
  const deptMutation = useMutation({
    mutationFn: organizationApi.createDepartment,
    onSuccess: (res) => {
      toast.success(res.message);
      setIsDeptOpen(false);
      setDeptForm(EMPTY_DEPT_FORM);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to create department."))),
  });
  const submitDept = (e: FormEvent) => {
    e.preventDefault();
    if (!deptForm.name.trim() || !deptForm.branchId) {
      toast.error(tr("Please provide department name and select a parent branch."));
      return;
    }
    deptMutation.mutate({ name: deptForm.name.trim(), branchId: deptForm.branchId });
  };

  // ----- Create designation -----
  const [isDesigOpen, setIsDesigOpen] = useState(false);
  const [desigForm, setDesigForm] = useState(EMPTY_DESIG_FORM);
  const desigMutation = useMutation({
    mutationFn: organizationApi.createDesignation,
    onSuccess: (res) => {
      toast.success(res.message);
      setIsDesigOpen(false);
      setDesigForm(EMPTY_DESIG_FORM);
      queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, tr("Failed to create designation."))),
  });
  const submitDesig = (e: FormEvent) => {
    e.preventDefault();
    if (!desigForm.name.trim()) {
      toast.error(tr("Designation name is required"));
      return;
    }
    if (desigForm.branchIds.length === 0 || desigForm.departmentIds.length === 0) {
      toast.error(tr("Safety Rule: Link to at least 1 branch and 1 department."));
      return;
    }
    desigMutation.mutate({
      name: desigForm.name.trim(),
      departmentIds: desigForm.departmentIds,
      branchIds: desigForm.branchIds,
    });
  };

  return {
    branches,
    departments,
    designations,
    activeBranch,
    filteredBranches,
    filteredDepartments,
    filteredDesignations,
    openCreateBranch: () => setIsBranchOpen(true),
    openCreateDept: () => setIsDeptOpen(true),
    openCreateDesig: () => setIsDesigOpen(true),
    /** Props for <CreateBranchModal />. */
    branchModal: {
      open: isBranchOpen,
      onOpenChange: setIsBranchOpen,
      branchData: branchForm,
      onDataChange: setBranchForm,
      onSubmit: submitBranch,
      isLoading: branchMutation.isPending,
    },
    /** Props for <CreateDepartmentModal />. */
    deptModal: {
      open: isDeptOpen,
      onOpenChange: setIsDeptOpen,
      deptData: deptForm,
      onDataChange: setDeptForm,
      branchesList: branches,
      onSubmit: submitDept,
      isLoading: deptMutation.isPending,
    },
    /** Props for <CreateDesignationModal />. */
    desigModal: {
      open: isDesigOpen,
      onOpenChange: setIsDesigOpen,
      desigData: desigForm,
      onDataChange: setDesigForm,
      branchesList: branches,
      departmentsList: departments,
      onSubmit: submitDesig,
      isLoading: desigMutation.isPending,
    },
  };
}
