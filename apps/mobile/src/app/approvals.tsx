import React, { useState } from "react";
import { RequestList } from "@/components/lists";
import { Screen, Segmented, loadMore } from "@/components/ui";
import { useRequestList } from "@/lib/queries";

export default function Approvals() {
  const [status, setStatus] = useState<"PENDING" | "ALL">("PENDING");
  const list = useRequestList(false, status);

  return (
    <Screen back title="Approvals" refreshing={list.isRefetching && !list.isFetchingNextPage} onRefresh={() => void list.refetch()} onEndReached={loadMore(list)}>
      <Segmented
        value={status}
        onChange={setStatus}
        options={[
          { value: "PENDING", label: "Waiting" },
          { value: "ALL", label: "All" },
        ]}
      />
      <RequestList list={list} mine={false} empty={status === "PENDING" ? "Nothing is waiting" : "No requests"} />
    </Screen>
  );
}
