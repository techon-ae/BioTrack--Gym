import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { DASHBOARD_PERIODS, MAX_DASHBOARD_RANGE_DAYS, daysBetween, isRealDate, type DashboardPeriod, type ExpiryDays } from "@biometric/shared";
import { gymDashboardApi } from "../services/gym-dashboard.service";

const isoToday = () => new Date().toLocaleDateString("en-CA");

/** A custom range the server would accept: two real dates in order, within a year. */
export const customRangeProblem = (from: string, to: string): string | null => {
  if (!isRealDate(from) || !isRealDate(to)) return "Pick both dates.";
  if (to < from) return "The end date cannot be before the start date.";
  if (daysBetween(from, to) + 1 > MAX_DASHBOARD_RANGE_DAYS) return "Choose at most one year.";
  return null;
};

/** The gym dashboard: its period, custom dates, expiry window and the figures for them. */
export function useGymDashboard(branchId: string | null) {
  const [period, setPeriod] = useState<DashboardPeriod>(DASHBOARD_PERIODS[0]);
  const [from, setFrom] = useState(isoToday);
  const [to, setTo] = useState(isoToday);
  const [expiryDays, setExpiryDays] = useState<ExpiryDays>(7);
  const problem = period === "custom" ? customRangeProblem(from, to) : null;
  const query = useQuery({
    queryKey: ["dashboard", "gym", period, period === "custom" ? from : "", period === "custom" ? to : "", expiryDays, branchId],
    queryFn: () => gymDashboardApi.get({ period, from, to, expiryDays, branchId }),
    enabled: !problem,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  return { period, setPeriod, from, setFrom, to, setTo, expiryDays, setExpiryDays, problem, ...query };
}
