import React, { useMemo, useState } from "react";
import { FolderKanban, Plus, Trash2, Pencil, Users, UserX } from "lucide-react";
import { Avatar, Button, DataTable, FilterBar, FilterSelect, RowMenu, SearchField, type ColumnDef, type RowMenuItem, StatCard } from "@biometric/ui";
import type { MemberGroupRecord } from "@biometric/shared";
import { tr } from "@/i18n";

interface MemberGroupsViewProps {
  /** Opens the add form; left out when the person may not add. */
  onAdd?: () => void;
  groups: MemberGroupRecord[];
  onEditGroup: (grp: MemberGroupRecord) => void;
  onDeleteGroup: (id: string, name: string) => void;
  canUpdate: boolean;
  canDelete: boolean;
}

const memberCountOf = (g: MemberGroupRecord) => g.memberCount || g.members?.length || 0;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${tr(n === 1 ? one : many)}`;

export const MemberGroupsView: React.FC<MemberGroupsViewProps> = ({
  onAdd,
  groups,
  onEditGroup,
  onDeleteGroup,
  canUpdate,
  canDelete,
}) => {
  const [search, setSearch] = useState("");
  const [sizeFilter, setSizeFilter] = useState("ALL");

  const groupColumns = useMemo<ColumnDef<MemberGroupRecord>[]>(
    () =>
      (
        [
          {
            accessorKey: "name",
            header: tr("Group"),
            cell: ({ row }) => (
              <div className="flex items-center gap-3">
                <Avatar name={row.original.name} size="sm" />
                <div className="min-w-0">
                  <span className="block font-medium text-ink">{row.original.name}</span>
                  {row.original.description && <span className="line-clamp-1 text-xs text-ink-2">{row.original.description}</span>}
                </div>
              </div>
            ),
          },
          {
            accessorKey: "memberCount",
            header: tr("Members"),
            cell: ({ row }) => {
              const count = memberCountOf(row.original);
              return <span className="tabular-nums text-ink-2">{plural(count, "person", "people")}</span>;
            },
          },
          {
            id: "membersList",
            header: tr("Who is in it"),
            enableSorting: false,
            cell: ({ row }) => {
              const members = row.original.members || [];
              if (members.length === 0) return <span className="text-ink-3">{tr("Nobody yet")}</span>;
              const shown = members.slice(0, 5);
              return (
                <div className="flex items-center">
                  <div className="flex -space-x-2">
                    {shown.map((m) => (
                      <Avatar key={m.memberCode} name={`${m.firstName} ${m.lastName ?? ""}`.trim()} size="sm" className="ring-2 ring-white" title={`${m.firstName} ${m.lastName ?? ""} (${m.memberCode})`.trim()} />
                    ))}
                  </div>
                  {members.length > shown.length && (
                    <span className="ms-2 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary">+{members.length - shown.length}</span>
                  )}
                </div>
              );
            },
          },
          {
            id: "actions",
            header: () => <span className="sr-only">{tr("Actions")}</span>,
            enableSorting: false,
            cell: ({ row }) => {
              const grp = row.original;
              const items: RowMenuItem[] = [];
              if (canUpdate) items.push({ label: tr("Edit"), icon: Pencil, onSelect: () => onEditGroup(grp) });
              if (canDelete) items.push({ label: tr("Delete"), icon: Trash2, tone: "danger", separated: canUpdate, onSelect: () => onDeleteGroup(grp.id, grp.name) });
              return (
                <div className="flex justify-end">
                  <RowMenu items={items} label={tr("Actions for {name}", { name: grp.name })} />
                </div>
              );
            },
          },
        ] as ColumnDef<MemberGroupRecord>[]
      ).filter((col) => canUpdate || canDelete || col.id !== "actions"),
    [onEditGroup, onDeleteGroup, canUpdate, canDelete]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter((g) => {
      const n = memberCountOf(g);
      if (sizeFilter === "WITH" && n === 0) return false;
      if (sizeFilter === "EMPTY" && n > 0) return false;
      return !q || g.name.toLowerCase().includes(q) || (g.description ?? "").toLowerCase().includes(q);
    });
  }, [groups, search, sizeFilter]);

  const counts = groups.map(memberCountOf);
  const largest = counts.length > 0 ? Math.max(...counts) : 0;
  const emptyGroups = counts.filter((n) => n === 0).length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label={tr("Groups")} value={groups.length} hint={tr("Used for shifts and rules")} icon={FolderKanban} />
        <StatCard
          label={tr("Largest group")}
          value={largest}
          hint={largest === 1 ? tr("person") : tr("people")}
          icon={Users}
          tone="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          label={tr("Empty groups")}
          value={emptyGroups}
          hint={emptyGroups > 0 ? tr("Add people or delete them") : tr("Every group has people")}
          icon={UserX}
          tone="bg-amber-50 text-amber-600"
        />
      </div>

      <FilterBar right={
          <>
            <SearchField value={search} onValueChange={setSearch} placeholder={tr("Search groups...")} />
            {onAdd && (
          <Button variant="primary" className="gap-1.5" onClick={onAdd}>
            <Plus className="w-3.5 h-3.5" />
            {tr("Add group")}
          </Button>
        )}
          </>
        }>
        <FilterSelect label={tr("Members")} value={sizeFilter} onChange={(e) => setSizeFilter(e.target.value)}>
          <option value="ALL">{tr("All groups")}</option>
          <option value="WITH">{tr("With people")}</option>
          <option value="EMPTY">{tr("Empty")}</option>
        </FilterSelect>
      </FilterBar>

      <DataTable
        columns={groupColumns}
        data={visible}
        pageSize={10}
        noun="groups"
        emptyMessage={groups.length ? tr("No groups match the filters.") : tr("No groups yet. Add one to give a shift or rule to many people at once.")}
      />
    </div>
  );
};
