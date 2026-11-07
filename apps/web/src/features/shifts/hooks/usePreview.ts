import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { shiftsApi, type PreviewParams } from "../services/shifts.service";
import { organizationApi } from "../../organization/services/organization.service";

/** Calculated schedule (one page of employees) for the chosen filters. Nothing is stored. */
export const usePreview = (params: PreviewParams) =>
  useQuery({
    queryKey: ["shifts", "preview", params],
    queryFn: () => shiftsApi.getPreview(params),
    enabled: !!params.from && !!params.to && params.to >= params.from,
    placeholderData: keepPreviousData,
  });

export const usePreviewFilters = () => {
  const branches = useQuery({ queryKey: ["org", "branches"], queryFn: organizationApi.getBranches });
  const departments = useQuery({
    queryKey: ["org", "departments"],
    queryFn: organizationApi.getDepartments,
  });
  return { branches: branches.data ?? [], departments: departments.data ?? [] };
};
