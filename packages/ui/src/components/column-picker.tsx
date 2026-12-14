import * as React from "react";
import type { Table } from "@tanstack/react-table";
import { Columns3 } from "lucide-react";
import { cn } from "../utils";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { uiText } from "./ui-text";

/** The name of a column for the picker: its text header, else `meta.label`. Null: it cannot be hidden. */
export function columnLabel(columnDef: { header?: unknown; meta?: unknown }): string | null {
  if (typeof columnDef.header === "string" && columnDef.header.trim()) return columnDef.header;
  const label = (columnDef.meta as { label?: string } | undefined)?.label;
  return label?.trim() ? label : null;
}

/** "Columns" menu: tick the columns to show. At least one always stays. */
export function ColumnPicker<TData>({ table, dark = false }: { table: Table<TData>; dark?: boolean }) {
  const hideable = table.getAllLeafColumns().filter((c) => c.getCanHide() && columnLabel(c.columnDef));
  const shown = hideable.filter((c) => c.getIsVisible()).length;
  const hidden = hideable.length - shown;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
            dark ? "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800" : "border-line bg-white text-ink-2 hover:text-ink"
          )}
        >
          <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
          {uiText("Columns")}
          {hidden > 0 && <span className="text-ink-3">({hidden} hidden)</span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="max-h-80 w-56 overflow-y-auto">
        <DropdownMenuLabel>{uiText("Show columns")}</DropdownMenuLabel>
        {hideable.map((column) => (
          <DropdownMenuCheckboxItem
            key={column.id}
            checked={column.getIsVisible()}
            // The last shown column cannot be hidden.
            disabled={column.getIsVisible() && shown === 1}
            onCheckedChange={(v) => column.toggleVisibility(Boolean(v))}
            onSelect={(e) => e.preventDefault()}
          >
            {columnLabel(column.columnDef)}
          </DropdownMenuCheckboxItem>
        ))}
        {hidden > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => hideable.forEach((c) => c.toggleVisibility(true))}>{uiText("Show all")}</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
