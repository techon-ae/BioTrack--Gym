import React, { useMemo, useState } from "react";
import { Pencil, Plus, Power, Trash2 } from "lucide-react";
import {
  Button, ConfirmDialog, DataTable, FilterBar, FilterSelect, FormDialog, RowMenu, SearchField, StatusBadge,
  type ColumnDef, type RowMenuItem,
} from "@biometric/ui";
import type { UseMutationResult } from "@tanstack/react-query";
import { tr } from "@/i18n";

interface Base {
  id: string;
  name: string;
  isActive: boolean;
}

export interface SetupListShellProps<Item extends Base, Form> {
  /** One word for the toasts and buttons, e.g. "plan". */
  noun: string;
  items: Item[];
  isLoading: boolean;
  columns: ColumnDef<Item, unknown>[];
  /** Extra text a search should match besides the name. */
  searchText?: (item: Item) => string;
  emptyForm: Form;
  toForm: (item: Item) => Form;
  /** Returns the request body, or an error message to show. */
  toInput: (form: Form) => { input: unknown } | { error: string };
  renderForm: (form: Form, setForm: React.Dispatch<React.SetStateAction<Form>>) => React.ReactNode;
  /** Same item with only "on" changed, for the switch-off action. */
  withActive: (item: Item, isActive: boolean) => unknown;
  save: UseMutationResult<unknown, unknown, { id: string | null; input: never }>;
  remove: UseMutationResult<unknown, unknown, string>;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  dialogSize?: "sm" | "md";
  /** More row actions (before Delete), such as "Open door". */
  extraActions?: (item: Item) => RowMenuItem[];
  /** More buttons beside Add. */
  headerExtra?: React.ReactNode;
}

/**
 * The shared frame of every gym setup list: search, on/off filter, add button, table with a
 * row menu (edit, switch on or off, delete) and the add/edit dialog. Each list brings its own
 * columns and form.
 */
export function SetupListShell<Item extends Base, Form>(props: SetupListShellProps<Item, Form>) {
  const { noun, items, columns, save, remove } = props;
  const word = tr(noun);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [form, setForm] = useState<Form>(props.emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Item | null>(null);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (status === "ACTIVE" && !item.isActive) return false;
      if (status === "INACTIVE" && item.isActive) return false;
      if (!q) return true;
      return `${item.name} ${props.searchText?.(item) ?? ""}`.toLowerCase().includes(q);
    });
  }, [items, search, status, props]);

  const open = (item: Item | "new") => {
    setForm(item === "new" ? props.emptyForm : props.toForm(item));
    setFormError(null);
    setEditing(item);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const out = props.toInput(form);
    if ("error" in out) return setFormError(tr(out.error));
    const id = editing && editing !== "new" ? editing.id : null;
    save.mutate({ id, input: out.input as never }, { onSuccess: () => setEditing(null) });
  };

  const allColumns = useMemo<ColumnDef<Item, unknown>[]>(() => {
    const menu = (item: Item): RowMenuItem[] => {
      const list: RowMenuItem[] = [];
      if (props.canUpdate) {
        list.push({ label: tr("Edit"), icon: Pencil, onSelect: () => open(item) });
        list.push({
          label: item.isActive ? tr("Switch off") : tr("Switch on"),
          icon: Power,
          onSelect: () => save.mutate({ id: item.id, input: props.withActive(item, !item.isActive) as never }),
        });
      }
      list.push(...(props.extraActions?.(item) ?? []));
      if (props.canDelete) list.push({ label: tr("Delete"), icon: Trash2, tone: "danger", separated: true, onSelect: () => setDeleting(item) });
      return list;
    };
    return [
      ...columns,
      {
        id: "status",
        header: tr("Status"),
        cell: ({ row }) => <StatusBadge status={row.original.isActive ? "ACTIVE" : "INACTIVE"} />,
      },
      {
        id: "actions",
        header: "",
        enableHiding: false,
        cell: ({ row }) => {
          const list = menu(row.original);
          return list.length ? <RowMenu items={list} label={tr("Actions for {name}", { name: row.original.name })} /> : null;
        },
      },
    ];
    // open is stable enough: it only reads props passed on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns, props.canUpdate, props.canDelete, props.extraActions, save]);

  return (
    <div className="space-y-3">
      <FilterBar
        right={
          <>
            {props.headerExtra}
            {props.canCreate && (
              <Button variant="primary" className="gap-1.5" onClick={() => open("new")}>
                <Plus className="w-3.5 h-3.5" />
                {tr("Add {noun}", { noun: word })}
              </Button>
            )}
          </>
        }
      >
        <SearchField value={search} onValueChange={setSearch} placeholder={tr("Search {noun}s", { noun: word })} />
        <FilterSelect label={tr("Status")} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="ALL">{tr("All")}</option>
          <option value="ACTIVE">{tr("On")}</option>
          <option value="INACTIVE">{tr("Off")}</option>
        </FilterSelect>
      </FilterBar>

      <DataTable columns={allColumns} data={visible} isLoading={props.isLoading} noun={noun} emptyMessage={tr("No {noun}s yet.", { noun: word })} />

      <FormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === "new" ? tr("Add {noun}", { noun: word }) : tr("Edit {noun}", { noun: word })}
        size={props.dialogSize ?? "sm"}
        onSubmit={submit}
        submitLabel={tr("Save")}
        isLoading={save.isPending}
        footerNote={formError ? <span className="text-bad">{formError}</span> : undefined}
      >
        {props.renderForm(form, setForm)}
      </FormDialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={tr("Delete {noun}?", { noun: word })}
        description={tr("\"{name}\" will be deleted. If it is already in use, switch it off instead.", { name: deleting?.name })}
        confirmLabel={tr("Delete")}
        variant="danger"
        isLoading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
      />
    </div>
  );
}
