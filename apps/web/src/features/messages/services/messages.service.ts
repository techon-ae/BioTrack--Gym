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
  designations: { id: string; name: string }[];
  employees: {
    id: string;
    name: string;
    employeeCode: string;
    branchId: string;
    departmentId: string;
    designationId: string | null;
  }[];
}

export const messagesApi = {
  getMessages() {
    return apiClient<MessageItem[]>("/messages");
  },
  getMessage(id: string) {
    return apiClient<MessageDetail>(`/messages/${id}`);
  },
  getOptions() {
    return apiClient<MessageOptions>("/messages/options");
  },
  createMessage(data: MessagePayload) {
    return apiClient<{ message: string; item: MessageDetail }>("/messages", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  deleteMessage(id: string) {
    return apiClient<{ message: string; id: string }>(`/messages/${id}`, {
      method: "DELETE",
    });
  },
};
