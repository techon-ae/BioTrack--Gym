import React, { useState } from "react";
import { useRouter } from "expo-router";
import { Plus } from "lucide-react-native";
import { RequestList } from "@/components/lists";
import { Button, Chips, Screen, loadMore } from "@/components/ui";
import { useRequestList } from "@/lib/queries";

type Filter = "ALL" | "PENDING" | "APPROVED" | "REJECTED" | "REVOKED";

export default function Requests() {
  const router = useRouter();
  const [status, setStatus] = useState<Filter>("ALL");
  const list = useRequestList(true, status);

  return (
    <Screen
      tab
      title="My requests"
      floating={<Button size="lg" label="New request" icon={Plus} onPress={() => router.push("/request/new")} />}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => void list.refetch()}
      onEndReached={loadMore(list)}
    >
      <Chips<Filter>
        value={status}
        onChange={setStatus}
        options={[
          { value: "ALL", label: "All" },
          { value: "PENDING", label: "Waiting" },
          { value: "APPROVED", label: "Approved" },
          { value: "REJECTED", label: "Rejected" },
          { value: "REVOKED", label: "Revoked" },
        ]}
      />
      <RequestList list={list} mine empty="No requests here" />
    </Screen>
  );
}
