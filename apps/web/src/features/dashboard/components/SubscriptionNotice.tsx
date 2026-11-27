import React from "react";
import { CalendarClock } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { formatDate } from "@biometric/ui";
import { Role } from "@biometric/shared";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "../../auth/hooks/useAuth";

interface Notice {
  planName: string;
  endsOn: string;
  daysLeft: number;
}

/** Tells a company admin, from 14 days before, that the subscription is about to end. */
export const SubscriptionNotice: React.FC = () => {
  const isAdmin = useAuth().user?.role === Role.COMPANY_ADMIN;
  const query = useQuery({
    queryKey: ["subscription", "notice"],
    queryFn: async () => (await apiClient<{ notice: Notice | null }>("/subscription/notice")).notice,
    enabled: isAdmin,
    refetchInterval: 60 * 60_000,
  });
  const notice = query.data;
  if (!isAdmin || !notice) return null;
  const when = notice.daysLeft === 0 ? "today" : `in ${notice.daysLeft} ${notice.daysLeft === 1 ? "day" : "days"}`;
  const urgent = notice.daysLeft <= 3;

  return (
    <div
      role="alert"
      className={`mx-6 mb-2 flex shrink-0 items-center gap-3 rounded-2xl border px-4 py-3 text-sm lg:mx-8 ${
        urgent ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-900"
      }`}
    >
      <CalendarClock className="h-5 w-5 shrink-0" aria-hidden="true" />
      <p>
        <span className="font-semibold">
          Your {notice.planName} subscription ends {when}
        </span>{" "}
        ({formatDate(notice.endsOn)}). The day after, nobody can sign in until it is renewed. Contact your BioTrack provider.
      </p>
    </div>
  );
};
