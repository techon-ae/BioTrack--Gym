import { useQuery } from "@tanstack/react-query";
import { shiftsApi, type PreviewParams } from "../services/shifts.service";
import { organizationApi } from "../../organization/services/organization.service";

/** Calculated schedule for the chosen filters. Nothing is stored server side. */
export const usePreview = (params: PreviewParams) =>
  useQuery({
    queryKey: ["shifts", "preview", params],
    queryFn: () => shiftsApi.getPreview(params),
    enabled: !!params.from && !!params.to && params.to >= params.from,
  });

export const usePreviewFilters = () => {
  const branches = useQuery({ queryKey: ["org", "branches"], queryFn: organizationApi.getBranches });
  const departments = useQuery({
    queryKey: ["org", "departments"],
    queryFn: organizationApi.getDepartments,
  });
  const targets = useQuery({
    queryKey: ["shifts", "assignment-targets"],
    queryFn: shiftsApi.getAssignmentTargets,
  });
  return {
    branches: branches.data ?? [],
    departments: departments.data ?? [],
    employees: targets.data?.employees ?? [],
  };
};
