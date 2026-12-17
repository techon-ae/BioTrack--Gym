import { API_BASE_URL, ApiError, apiClient } from "@/lib/api-client";
import { downloadFile } from "@/lib/download-file";
import type { CrudApi } from "@/features/gym-setup/hooks/useSetupList";
import type { InvoiceStatus, StockInvoiceKind } from "@biometric/shared";

export interface ProductCategoryItem {
  id: string;
  name: string;
  isActive: boolean;
  productsCount: number;
}
export type ProductCategoryInput = Pick<ProductCategoryItem, "name" | "isActive">;

export interface SupplierItem {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  taxNumber: string | null;
  isActive: boolean;
  invoicesCount: number;
}
export type SupplierInput = Omit<SupplierItem, "id" | "invoicesCount">;

export interface ProductItem {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  categoryId: string | null;
  categoryName: string | null;
  unit: string;
  salePrice: string;
  costPrice: string;
  taxRate: string;
  trackStock: boolean;
  minStock: string | null;
  isActive: boolean;
  onHand: string;
  imageVersion: string | null;
}

export interface ProductInput {
  name: string;
  sku: string;
  barcode: string | null;
  categoryId: string | null;
  unit: string;
  salePrice: string;
  costPrice: string;
  taxRate: string;
  trackStock: boolean;
  minStock: string | null;
  isActive: boolean;
}

export interface ProductPage {
  items: ProductItem[];
  total: number;
  page: number;
  pageSize: number;
  lowStockCount: number;
}

export interface ProductFilters {
  search: string;
  categoryId: string;
  branchId: string;
  status: "ALL" | "ACTIVE" | "INACTIVE";
  lowStock: boolean;
}

export interface ProductOption {
  id: string;
  name: string;
  sku: string;
  unit: string;
  costPrice: string;
  salePrice: string;
  taxRate: string;
  trackStock: boolean;
}

export interface StockInvoiceRow {
  id: string;
  kind: StockInvoiceKind;
  number: string;
  status: InvoiceStatus;
  invoiceDate: string;
  branchId: string;
  branchName: string;
  supplierId: string | null;
  supplierName: string | null;
  supplierRef: string | null;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  total: string;
  linesCount: number;
  /** Paid to the supplier so far. */
  paid: string;
  /** Still owed to the supplier (a posted purchase only; 0.00 otherwise). */
  balance: string;
}

export interface StockInvoicePage {
  items: StockInvoiceRow[];
  total: number;
  page: number;
  pageSize: number;
  /** Over every invoice the filters match. */
  summary: { invoices: number; posted: number; postedValue: string };
}

export interface SupplierPaymentInput {
  paymentMethodId: string;
  amount: string;
  reference?: string;
}

export interface StockInvoiceLine {
  id: string;
  lineNo: number;
  productId: string | null;
  productName: string;
  sku: string | null;
  unit: string | null;
  quantity: string;
  unitPrice: string;
  discount: string;
  taxRate: string;
  taxAmount: string;
  lineTotal: string;
}

export interface StockInvoiceDetail extends StockInvoiceRow {
  notes: string | null;
  createdBy: string | null;
  postedAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  lines: StockInvoiceLine[];
}

export interface StockInvoiceFilters {
  search: string;
  kind: "" | StockInvoiceKind;
  status: "" | InvoiceStatus;
  supplierId: string;
  branchId: string;
  from: string;
  to: string;
}

export interface StockInvoiceInput {
  kind: StockInvoiceKind;
  branchId: string;
  invoiceDate: string;
  supplierId: string | null;
  supplierRef: string | null;
  notes: string | null;
  post: boolean;
  lines: { productId: string; quantity: string; unitPrice: string; discount?: string; taxRate?: string }[];
}

interface Saved {
  id: string;
  message: string;
}

const send = <T>(path: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown) =>
  apiClient<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

const query = (values: Record<string, string | number | boolean>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) if (v !== "" && v !== false && v !== "ALL") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};

function crud<Item, Input>(path: string): CrudApi<Item, Input> {
  return {
    list: () => apiClient<Item[]>(path),
    create: (input) => send<Saved>(path, "POST", input),
    update: (id, input) => send<Saved>(`${path}/${id}`, "PUT", input),
    remove: (id) => send<Saved>(`${path}/${id}`, "DELETE"),
  };
}

export const categoriesApi = crud<ProductCategoryItem, ProductCategoryInput>("/product-categories");
export const suppliersApi = crud<SupplierItem, SupplierInput>("/suppliers");

export const productsApi = {
  list: (f: ProductFilters, page: number, pageSize: number) => apiClient<ProductPage>(`/products${query({ ...f, page, pageSize })}`),
  options: (search: string, page = 1, pageSize = 20) => apiClient<ProductOption[]>(`/products/options${query({ search, page, pageSize })}`),
  save: (id: string | null, input: ProductInput) => (id ? send<Saved>(`/products/${id}`, "PUT", input) : send<Saved>("/products", "POST", input)),
  setActive: (id: string, isActive: boolean) => send<Saved>(`/products/${id}/active`, "PATCH", { isActive }),
  remove: (id: string) => send<Saved>(`/products/${id}`, "DELETE"),
  removeImage: (id: string) => send<Saved>(`/products/${id}/image`, "DELETE"),
  /** The picture's address; `version` changes when the picture does, so the browser reloads it. */
  imageUrl: (id: string, version: string) => `${API_BASE_URL}/products/${id}/image?v=${version}`,
  async uploadImage(id: string, file: File): Promise<Saved> {
    const body = new FormData();
    body.append("image", file);
    const res = await fetch(`${API_BASE_URL}/products/${id}/image`, { method: "POST", body, credentials: "include" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(typeof json.message === "string" ? json.message : "Could not save the picture.", res.status);
    return json as Saved;
  },
};

export const stockInvoicesApi = {
  list: (f: StockInvoiceFilters, page: number, pageSize: number) =>
    apiClient<StockInvoicePage>(`/stock-invoices${query({ ...f, page, pageSize })}`),
  exportExcel: (f: StockInvoiceFilters) => downloadFile(`/stock-invoices/export${query({ ...f })}`, "purchases.xlsx"),
  pay: (id: string, input: SupplierPaymentInput) => send<Saved>(`/stock-invoices/${id}/payments`, "POST", input),
  detail: (id: string) => apiClient<StockInvoiceDetail>(`/stock-invoices/${id}`),
  create: (input: StockInvoiceInput) => send<Saved & { number: string }>("/stock-invoices", "POST", input),
  update: (id: string, input: StockInvoiceInput) => send<Saved & { number: string }>(`/stock-invoices/${id}`, "PUT", input),
  remove: (id: string) => send<Saved>(`/stock-invoices/${id}`, "DELETE"),
  post: (id: string) => send<Saved>(`/stock-invoices/${id}/post`, "POST", {}),
  void: (id: string, reason: string) => send<Saved>(`/stock-invoices/${id}/void`, "POST", { reason: reason || undefined }),
};
