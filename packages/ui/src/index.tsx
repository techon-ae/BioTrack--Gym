import { cn } from "./utils";

export { cn };

// Radix-based primitives
export * from "./components/collapsible";
export * from "./components/dialog";
export * from "./components/dropdown-menu";
export { Popover, PopoverTrigger, PopoverAnchor, PopoverClose, PopoverContent } from "./components/popover";
export * from "./components/tabs";
export * from "./components/switch";
// Named on purpose so they win over any same-named lucide icon.
export { ToggleGroup, ToggleGroupItem } from "./components/toggle-group";
export { RadioGroup, RadioGroupItem, RadioGroupIndicator } from "./components/radio-group";
export * from "./components/data-table";
export * from "./components/toaster";
export { type ColumnDef } from "@tanstack/react-table";
export { ColumnPicker, columnLabel } from "./components/column-picker";

// Core components (one file each)
// Named exports on purpose: they take precedence over the lucide star export below
// (lucide also ships a `Badge` icon).
export { Button, type ButtonProps } from "./components/button";
export { Input, type InputProps } from "./components/input";
export { MultiDropdown, type MultiDropdownOption, type MultiDropdownProps } from "./components/multi-dropdown";
export { ListSearch, matchOptions, type ListSearchProps } from "./components/list-search";
export { TimePicker, parseClock, type TimePickerProps } from "./components/time-picker";
export { DatePicker, formatDate, parseDateText, type DatePickerProps } from "./components/date-picker";
export {
  formatClock,
  formatInstantDateTime,
  formatInstantTime,
  getTimeFormat,
  setTimeFormat,
  timeFormatOptions,
  useTimeFormat,
  uses12Hour,
  type TimeFormat,
} from "./time-format";
export { Select, type SelectProps } from "./components/select";
export { Textarea, type TextareaProps } from "./components/textarea";
export { Card, type CardProps } from "./components/card";
export { Badge, type BadgeProps } from "./components/badge";

// Composite / layout components.
// Named exports on purpose: they take precedence over the lucide star export below.
export { FormField, type FormFieldProps } from "./components/form-field";
export { Avatar, getInitials, type AvatarProps } from "./components/avatar";
export { EmptyState, type EmptyStateProps } from "./components/empty-state";
export { StatCard, type StatCardProps } from "./components/stat-card";
export {
  Combobox,
  type ComboboxProps,
  type ComboboxOption,
} from "./components/combobox";
export {
  MultiSelect,
  type MultiSelectProps,
  type MultiSelectOption,
} from "./components/multi-select";
export { Skeleton } from "./components/skeleton";
export { ConfirmDialog, type ConfirmDialogProps } from "./components/confirm-dialog";
export { Sheet, SheetContent, SheetTitle, SheetDescription } from "./components/sheet";
export { FormDialog, FormSection, type FormDialogProps, type FormSectionProps } from "./components/form-dialog";
export { StatusBadge, type StatusBadgeProps } from "./components/status-badge";
export { RowMenu, type RowMenuProps, type RowMenuItem } from "./components/row-menu";
export { AvatarChip, type AvatarChipProps } from "./components/avatar-chip";
export { Breadcrumb, type BreadcrumbProps, type BreadcrumbItem } from "./components/breadcrumb";
export { Pagination, pageWindow, type PaginationProps } from "./components/pagination";
export {
  FilterBar,
  FilterSelect,
  SearchField,
  type FilterBarProps,
  type FilterSelectProps,
  type SearchFieldProps,
} from "./components/filter-bar";
export {
  BranchedMenu,
  type BranchedMenuProps,
  type BranchedMenuItem,
  type BranchedMenuChild,
} from "./components/branched-menu";

// Re-export Lucide icons for convenience across the monorepo
export * from "lucide-react";

export { DirectionProvider } from "@radix-ui/react-direction";
export { setUiTranslator } from "./components/ui-text";
