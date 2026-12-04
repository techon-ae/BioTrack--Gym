/** Everyone on the staff the person may see, narrowed by department or by name. */
import React, { useState } from "react";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ShieldOff, Users } from "lucide-react-native";
import { Avatar, Badge, Card, Chips, Empty, ListCard, Loading, MoreRows, Notice, Row, Screen, SearchField, T, loadMore } from "@/components/ui";
import { api, errorMessage, query } from "@/lib/api";
import { createCan } from "@/lib/permissions";
import { usePaged, useTeamAccess, type Page } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useDebounced } from "@/lib/useDebounced";
import { colors } from "@/theme";

interface Employee {
  id: string;
  firstName: string;
  lastName: string | null;
  employeeCode: string;
  departmentName: string | null;
  designationName: string | null;
  branchName: string | null;
  status: string;
}

interface Department {
  id: string;
  name: string;
  branchName: string;
}

export default function People() {
  const router = useRouter();
  const { user } = useSession();
  const allowed = createCan(user)("employees", "read");
  const team = useTeamAccess();
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("ALL");
  const term = useDebounced(search.trim());

  const departments = useQuery({ queryKey: ["departments"], queryFn: () => api<Department[]>("/organization/departments"), enabled: allowed });
  const people = usePaged<Page<Employee>>(
    ["employees", "list", department, term],
    (page) => api(`/employees${query({ departmentId: department === "ALL" ? null : department, search: term, status: "ACTIVE", page, pageSize: 30 })}`),
    allowed
  );

  if (!allowed) {
    return (
      <Screen back title="Employees">
        <Card>
          <Empty icon={ShieldOff} title="You cannot read employees" />
        </Card>
      </Screen>
    );
  }

  // The same name in two branches says which branch it is.
  const names = (departments.data ?? []).map((d) => d.name);
  const options = [
    { value: "ALL", label: "All" },
    ...(departments.data ?? []).map((d) => ({ value: d.id, label: names.filter((n) => n === d.name).length > 1 ? `${d.name} (${d.branchName})` : d.name })),
  ];
  // A person's calendar and punches need one of these rights.
  const canOpen = team.attendance || team.punches;
  const total = people.data?.pages[0]?.total;

  return (
    <Screen back title="Employees" refreshing={people.isRefetching && !people.isFetchingNextPage} onRefresh={() => void people.refetch()} onEndReached={loadMore(people)}>
      <SearchField value={search} onChange={setSearch} placeholder="Search name or code" />
      {options.length > 1 && <Chips value={department} onChange={setDepartment} options={options} />}
      {total !== undefined && (
        <T size={12} color={colors.ink2}>
          {total} {total === 1 ? "employee" : "employees"}
        </T>
      )}
      {!people.items ? (
        people.error ? (
          <Notice message={errorMessage(people.error)} />
        ) : (
          <Loading />
        )
      ) : people.items.length === 0 ? (
        <Card>
          <Empty icon={Users} title="Nobody to show" description={term ? "No one matches this search." : "There is no one in this department."} />
        </Card>
      ) : (
        <ListCard>
          {people.items.map((p) => {
            const name = [p.firstName, p.lastName].filter(Boolean).join(" ");
            return (
              <Row
                key={p.id}
                left={<Avatar name={name} />}
                title={name}
                subtitle={[p.employeeCode, p.designationName, p.departmentName].filter(Boolean).join(" · ")}
                right={p.status === "ACTIVE" ? undefined : <Badge status={p.status} />}
                onPress={canOpen ? () => router.push({ pathname: "/employee/[id]", params: { id: p.id, name, code: p.employeeCode } }) : undefined}
              />
            );
          })}
        </ListCard>
      )}
      <MoreRows list={people} />
    </Screen>
  );
}
