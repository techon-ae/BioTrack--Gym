import React from "react";
import { PunchList } from "@/components/lists";
import { Button, Card, Loading, MoreRows, Notice, Screen, loadMore } from "@/components/ui";
import { errorMessage } from "@/lib/api";
import { today } from "@/lib/format";
import { useDay, usePunches } from "@/lib/queries";
import { useSession } from "@/lib/session";

export default function Punches() {
  const { user } = useSession();
  const self = Boolean(user?.employeeId);
  const punches = usePunches(null, 25, self);
  // Times are shown in the branch's time zone, as on the web.
  const day = useDay(null, today(), self);

  return (
    <Screen back title="My punches" refreshing={punches.isRefetching && !punches.isFetchingNextPage} onRefresh={() => void punches.refetch()} onEndReached={loadMore(punches)}>
      {punches.items ? (
        <PunchList punches={punches.items} timeZone={day.data?.timeZone} />
      ) : punches.error ? (
        <Card>
          <Notice message={errorMessage(punches.error)} />
          <Button label="Try again" variant="outline" onPress={() => void punches.refetch()} />
        </Card>
      ) : (
        <Loading />
      )}
      <MoreRows list={punches} />
    </Screen>
  );
}
