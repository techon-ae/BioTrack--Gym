import { useEffect, useMemo, useState, type FormEvent } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import {
  messagesApi,
  type MessageItem,
  type MessageKind,
  type MessageOptions,
  type MessagePayload,
} from "../services/messages.service";

/** Rows per page in the Broadcasts table (the server caps it at 100). */
export const MESSAGES_PAGE_SIZE = 20;
export const DEFAULT_DURATION_MINUTES = "60";
/** Terminals only fit short notices; keep in sync with MESSAGE_MAX_LENGTH in the API DTO. */
export const MAX_CONTENT_LENGTH = 200;

/** TanStack Query keys. Everything starts with `messages`, so one invalidation refreshes all of it. */
export const messagesKeys = {
  all: ["messages"] as const,
  list: (page: number, search: string) => ["messages", "list", page, search] as const,
  detail: (id: string) => ["messages", "detail", id] as const,
  options: ["messages", "options"] as const,
  employees: (filters: object) => ["messages", "employees", filters] as const,
};

export interface MessageFormState {
  kind: MessageKind;
  content: string;
  /** Value of a datetime-local input; empty means "start now". */
  startsAt: string;
  durationMinutes: string;
  // PRIVATE: filters that narrow the employee search, then the chosen employee.
  branchFilter: string;
  departmentFilter: string;
  designationFilter: string;
  employeeId: string;
  /** Display name of the chosen employee (the search results change as the user types). */
  employeeLabel: string;
  // PUBLIC: the chosen targets.
  branchIds: string[];
  departmentIds: string[];
  designationIds: string[];
}

/** Blank compose form. PUBLIC is the default kind. */
export const EMPTY_MESSAGE_FORM: MessageFormState = {
  kind: "PUBLIC",
  content: "",
  startsAt: "",
  durationMinutes: DEFAULT_DURATION_MINUTES,
  branchFilter: "",
  departmentFilter: "",
  designationFilter: "",
  employeeId: "",
  employeeLabel: "",
  branchIds: [],
  departmentIds: [],
  designationIds: [],
};

/** Departments inside the chosen branches (all of them when no branch is chosen). */
export function filterDepartments(
  departments: MessageOptions["departments"],
  branchIds: string[]
) {
  return branchIds.length ? departments.filter((d) => branchIds.includes(d.branchId)) : departments;
}

/**
 * Designations linked to the chosen departments; when no department is chosen, to the
 * chosen branches; when neither is chosen, all of them.
 */
export function filterDesignations(
  designations: MessageOptions["designations"],
  branchIds: string[],
  departmentIds: string[]
) {
  if (departmentIds.length) {
    return designations.filter((d) => d.departmentIds.some((id) => departmentIds.includes(id)));
  }
  if (branchIds.length) {
    return designations.filter((d) => d.branchIds.some((id) => branchIds.includes(id)));
  }
  return designations;
}

/** Drops chosen departments and designations that the current branch choice no longer allows. */
export function pruneSelections(form: MessageFormState, options: MessageOptions): MessageFormState {
  const departments = filterDepartments(options.departments, form.branchIds);
  const departmentIds = form.departmentIds.filter((id) => departments.some((d) => d.id === id));
  const designations = filterDesignations(options.designations, form.branchIds, departmentIds);
  const designationIds = form.designationIds.filter((id) => designations.some((d) => d.id === id));
  return { ...form, departmentIds, designationIds };
}

/** Validates the form and builds the API payload; returns an error message when invalid. */
function buildPayload(form: MessageFormState): MessagePayload | string {
  const content = form.content.trim();
  if (!content) return "Message content is required.";
  if (content.length > MAX_CONTENT_LENGTH) {
    return `Message must be at most ${MAX_CONTENT_LENGTH} characters.`;
  }

  const durationMinutes = Number(form.durationMinutes);
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1) {
    return "Duration must be a whole number of minutes, at least 1.";
  }

  const startsAt = form.startsAt ? new Date(form.startsAt) : undefined;
  if (startsAt && Number.isNaN(startsAt.getTime())) return "Start time is not valid.";

  const base = { content, durationMinutes, startsAt: startsAt?.toISOString() };

  if (form.kind === "PRIVATE") {
    if (!form.employeeId) return "Select the employee this message is for.";
    return { ...base, kind: "PRIVATE", employeeId: form.employeeId };
  }

  if (form.branchIds.length + form.departmentIds.length + form.designationIds.length === 0) {
    return "Select at least one branch, department or designation.";
  }
  return {
    ...base,
    kind: "PUBLIC",
    branchIds: form.branchIds,
    departmentIds: form.departmentIds,
    designationIds: form.designationIds,
  };
}

interface UseMessagesOptions {
  /** Only fetch when the user may manage devices. */
  enabled: boolean;
  /** Header search box text; matched against message content on the server. */
  searchQuery: string;
}

/**
 * Everything the Broadcasts screen needs: the server-paginated message list, the compose
 * form with its employee search, the detail view and the delete confirmation. Server state
 * lives in TanStack Query; only modal and form state is local.
 */
export function useMessages({ enabled, searchQuery }: UseMessagesOptions) {
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchQuery.trim());

  // A new search always starts from the first page.
  useEffect(() => {
    setPage(1);
  }, [search]);

  const query = useQuery({
    queryKey: messagesKeys.list(page, search),
    queryFn: () =>
      messagesApi.getMessages({ page, pageSize: MESSAGES_PAGE_SIZE, search: search || undefined }),
    enabled,
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    if (query.error) toast.error(errorMessage(query.error, "Failed to load messages."));
  }, [query.error]);

  // Deleting the last row of the final page leaves it empty: step back one page.
  useEffect(() => {
    if (query.data && query.data.items.length === 0 && page > 1) setPage(page - 1);
  }, [query.data, page]);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<MessageFormState>(EMPTY_MESSAGE_FORM);
  const [employeeSearchText, setEmployeeSearchText] = useState("");
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deletingMessage, setDeletingMessage] = useState<MessageItem | null>(null);

  const optionsQuery = useQuery({
    queryKey: messagesKeys.options,
    queryFn: messagesApi.getOptions,
    enabled: enabled && isFormOpen,
  });

  const debouncedEmployeeSearch = useDebouncedValue(employeeSearchText.trim());
  const employeeFilters = {
    search: debouncedEmployeeSearch,
    branchId: form.branchFilter,
    departmentId: form.departmentFilter,
    designationId: form.designationFilter,
  };
  const employeesQuery = useQuery({
    queryKey: messagesKeys.employees(employeeFilters),
    queryFn: () =>
      messagesApi.searchEmployees({
        search: employeeFilters.search || undefined,
        branchId: employeeFilters.branchId || undefined,
        departmentId: employeeFilters.departmentId || undefined,
        designationId: employeeFilters.designationId || undefined,
      }),
    enabled: enabled && isFormOpen && form.kind === "PRIVATE",
    placeholderData: keepPreviousData,
  });

  const detailQuery = useQuery({
    queryKey: messagesKeys.detail(viewingId ?? ""),
    queryFn: () => messagesApi.getMessage(viewingId as string),
    enabled: enabled && !!viewingId,
  });

  const createMutation = useMutation({
    mutationFn: (payload: MessagePayload) => messagesApi.createMessage(payload),
    onSuccess: (res) => {
      toast.success(res.message);
      setIsFormOpen(false);
      setPage(1);
      queryClient.invalidateQueries({ queryKey: messagesKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to send message.")),
  });

  const retryMutation = useMutation({
    mutationFn: ({ messageId, deviceId }: { messageId: string; deviceId: string }) =>
      messagesApi.retryDelivery(messageId, deviceId),
    onSuccess: (res) => {
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: messagesKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to retry the delivery.")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => messagesApi.deleteMessage(id),
    onSuccess: (res) => {
      toast.info(res.message);
      setDeletingMessage(null);
      queryClient.invalidateQueries({ queryKey: messagesKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to delete message.")),
  });

  const employeeResults = useMemo(
    () =>
      (employeesQuery.data?.items ?? []).map((e) => ({
        value: e.id,
        label: `${e.name} (${e.employeeCode})`,
        description: `${e.departmentName} · ${e.branchName}`,
      })),
    [employeesQuery.data]
  );

  /** Opens a blank compose form. */
  const openCreate = () => {
    setForm(EMPTY_MESSAGE_FORM);
    setEmployeeSearchText("");
    setIsFormOpen(true);
  };

  /** Validates the form on the client, then sends it; the server validates again. */
  const submitForm = (e: FormEvent) => {
    e.preventDefault();
    const payload = buildPayload(form);
    if (typeof payload === "string") {
      toast.error(payload);
      return;
    }
    createMutation.mutate(payload);
  };

  /** Deletes the message the user confirmed in the dialog. */
  const confirmDelete = () => {
    if (deletingMessage) deleteMutation.mutate(deletingMessage.id);
  };

  const data = query.data;

  return {
    /** The current page of messages. */
    messages: data?.items ?? [],
    /** Totals for the summary tiles across all pages. */
    summary: data?.summary,
    pagination: {
      page,
      pageSize: MESSAGES_PAGE_SIZE,
      total: data?.total ?? 0,
      onPageChange: setPage,
    },
    isLoading: query.isLoading,
    openCreate,
    openDetail: (message: MessageItem) => setViewingId(message.id),
    requestDelete: setDeletingMessage,
    /** Props for <MessageComposeModal />. */
    composeModal: {
      open: isFormOpen,
      onOpenChange: setIsFormOpen,
      form,
      onFormChange: setForm,
      options: optionsQuery.data,
      isLoadingOptions: optionsQuery.isLoading,
      employeePicker: {
        results: employeeResults,
        hasMore: employeesQuery.data?.hasMore ?? false,
        isLoading: employeesQuery.isFetching,
        onSearchChange: setEmployeeSearchText,
      },
      onSubmit: submitForm,
      isLoading: createMutation.isPending,
    },
    /** Props for <MessageDetailModal />. */
    detailModal: {
      open: !!viewingId,
      onOpenChange: (open: boolean) => {
        if (!open) setViewingId(null);
      },
      message: detailQuery.data ?? null,
      isLoading: detailQuery.isLoading,
      /** Sends one failed delivery to its device again. */
      onRetry: (deviceId: string) => {
        if (viewingId) retryMutation.mutate({ messageId: viewingId, deviceId });
      },
      isRetrying: retryMutation.isPending,
    },
    /** Props for the delete <ConfirmDialog />. */
    deleteModal: {
      open: !!deletingMessage,
      onOpenChange: (open: boolean) => {
        if (!open) setDeletingMessage(null);
      },
      message: deletingMessage,
      onConfirm: confirmDelete,
      isLoading: deleteMutation.isPending,
    },
  };
}
