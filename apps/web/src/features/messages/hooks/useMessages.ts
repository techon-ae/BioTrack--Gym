import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@biometric/ui";
import { errorMessage } from "@/lib/error-message";
import {
  messagesApi,
  type MessageItem,
  type MessageKind,
  type MessageOptions,
  type MessagePayload,
} from "../services/messages.service";

export const messagesKeys = {
  all: ["messages"] as const,
  detail: (id: string) => ["messages", id] as const,
  options: ["messages", "options"] as const,
};

export const DEFAULT_DURATION_MINUTES = "60";
export const MAX_CONTENT_LENGTH = 200;

export interface MessageFormState {
  kind: MessageKind;
  content: string;
  /** Value of a datetime-local input; empty means "start now". */
  startsAt: string;
  durationMinutes: string;
  // PRIVATE: filters that narrow the employee picker, then the chosen employee.
  branchFilter: string;
  departmentFilter: string;
  designationFilter: string;
  employeeId: string;
  // PUBLIC: the chosen targets.
  branchIds: string[];
  departmentIds: string[];
  designationIds: string[];
}

export const EMPTY_MESSAGE_FORM: MessageFormState = {
  kind: "PUBLIC",
  content: "",
  startsAt: "",
  durationMinutes: DEFAULT_DURATION_MINUTES,
  branchFilter: "",
  departmentFilter: "",
  designationFilter: "",
  employeeId: "",
  branchIds: [],
  departmentIds: [],
  designationIds: [],
};

/** Employees matching the private-message filters (branch, department, designation). */
export function filterEmployees(
  employees: MessageOptions["employees"],
  form: Pick<MessageFormState, "branchFilter" | "departmentFilter" | "designationFilter">
) {
  return employees.filter(
    (e) =>
      (!form.branchFilter || e.branchId === form.branchFilter) &&
      (!form.departmentFilter || e.departmentId === form.departmentFilter) &&
      (!form.designationFilter || e.designationId === form.designationFilter)
  );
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
  searchQuery: string;
}

/**
 * Everything the Broadcasts screen needs: the cached message list, the compose form,
 * the detail view and the delete confirmation. Server state lives in TanStack Query;
 * only modal and form state is local.
 */
export function useMessages({ enabled, searchQuery }: UseMessagesOptions) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: messagesKeys.all,
    queryFn: messagesApi.getMessages,
    enabled,
  });

  useEffect(() => {
    if (query.error) toast.error(errorMessage(query.error, "Failed to load messages."));
  }, [query.error]);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<MessageFormState>(EMPTY_MESSAGE_FORM);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deletingMessage, setDeletingMessage] = useState<MessageItem | null>(null);

  const optionsQuery = useQuery({
    queryKey: messagesKeys.options,
    queryFn: messagesApi.getOptions,
    enabled: enabled && isFormOpen,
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
      queryClient.invalidateQueries({ queryKey: messagesKeys.all });
    },
    onError: (err) => toast.error(errorMessage(err, "Failed to send message.")),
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

  const allMessages = useMemo(() => query.data ?? [], [query.data]);

  const messages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allMessages;
    return allMessages.filter(
      (m) =>
        m.content.toLowerCase().includes(q) ||
        m.kind.toLowerCase().includes(q) ||
        m.targets.some((t) => t.name.toLowerCase().includes(q))
    );
  }, [allMessages, searchQuery]);

  const openCreate = () => {
    setForm(EMPTY_MESSAGE_FORM);
    setIsFormOpen(true);
  };

  const submitForm = (e: FormEvent) => {
    e.preventDefault();
    const payload = buildPayload(form);
    if (typeof payload === "string") {
      toast.error(payload);
      return;
    }
    createMutation.mutate(payload);
  };

  const confirmDelete = () => {
    if (deletingMessage) deleteMutation.mutate(deletingMessage.id);
  };

  return {
    /** Messages after the search filter. */
    messages,
    /** Unfiltered list, for the summary tiles. */
    allMessages,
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
