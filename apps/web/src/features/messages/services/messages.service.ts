import { apiClient } from "@/lib/api-client";

export type MessageKind = "PRIVATE" | "PUBLIC";
export type MessageStatus = "SCHEDULED" | "ACTIVE" | "EXPIRED";
export type DeliveryStatus = "PENDING" | "SENT" | "FAILED";
export type TargetType = "BRANCH" | "DEPARTMENT" | "DESIGNATION" | "EMPLOYEE";

export interface MessageTarget {
  type: TargetType;
  id: string;
  name: string;
}

export interface DeliveryCounts {
  total: number;
  pending: number;
  sent: number;
  failed: number;
}

export interface MessageItem {
  id: string;
  kind: MessageKind;
  content: string;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  createdAt: string;
  status: MessageStatus;
  delivery: DeliveryCounts;
  targets: MessageTarget[];
}

export interface MessageDeliveryItem {
  deviceId: string;
  deviceName: string;
  branchName: string;
  status: DeliveryStatus;
  sentAt: string | null;
  error: string | null;
}

export interface MessageDetail extends MessageItem {
  deliveries: MessageDeliveryItem[];
}

export interface MessagePayload {
  kind: MessageKind;
  content: string;
  /** ISO string; omitted to start immediately. */
  startsAt?: string;
  durationMinutes: number;
  /** PRIVATE only. */
  employeeId?: string;
  /** PUBLIC only. */
  branchIds?: string[];
  departmentIds?: string[];
  designationIds?: string[];
}

export interface MessageOptions {
  branches: { id: string; name: string }[];
  departments: { id: string; name: string; branchId: string }[];
  /** branchIds / departmentIds are the branches and departments the designation is linked to. */
  designations: { id: string; name: string; branchIds: string[]; departmentIds: string[] }[];
}

export interface MessageSummary {
  total: number;
  active: number;
  pendingDeliveries: number;
  failedDeliveries: number;
}

export interface MessagePage {
  items: MessageItem[];
  total: number;
  page: number;
  pageSize: number;
  /** Totals across every message in scope, not only this page. */
  summary: MessageSummary;
}

export interface EmployeeOption {
  id: string;
  name: string;
  employeeCode: string;
  branchName: string;
  departmentName: string;
}

export interface EmployeeSearchResult {
  items: EmployeeOption[];
  /** More employees match than were returned: the user should narrow the search. */
  hasMore: boolean;
}

export interface EmployeeSearchParams {
  search?: string;
  branchId?: string;
  departmentId?: string;
  designationId?: string;
}

/** Builds a query string, skipping empty values. */
const toQuery = (params: Record<string, string | number | undefined>) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.append(key, String(value));
  }
  const qs = query.toString();
  return qs ? `?${qs}` : "";
};

/** HTTP calls for the Broadcasts feature (all go through the shared api client). */
export const messagesApi = {
  getMessages(params: { page: number; pageSize: number; search?: string }) {
    return apiClient<MessagePage>(`/messages${toQuery(params)}`);
  },
  getMessage(id: string) {
    return apiClient<MessageDetail>(`/messages/${id}`);
  },
  getOptions() {
    return apiClient<MessageOptions>("/messages/options");
  },
  searchEmployees(params: EmployeeSearchParams) {
    return apiClient<EmployeeSearchResult>(`/messages/employees${toQuery({ ...params })}`);
  },
  createMessage(data: MessagePayload) {
    return apiClient<{ message: string; item: MessageDetail }>("/messages", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  retryDelivery(messageId: string, deviceId: string) {
    return apiClient<{ message: string; item: MessageDetail }>(
      `/messages/${messageId}/deliveries/${deviceId}/retry`,
      { method: "POST" }
    );
  },
  deleteMessage(id: string) {
    return apiClient<{ message: string; id: string }>(`/messages/${id}`, {
      method: "DELETE",
    });
  },
};
