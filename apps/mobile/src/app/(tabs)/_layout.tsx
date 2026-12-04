import React, { useEffect } from "react";
import { useRouter } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarCheck, FileText, House, Menu, Users, type LucideIcon } from "lucide-react-native";
import { onPushTapped, registerPush } from "@/lib/push";
import { usePendingApprovals, useTeamAccess } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { colors, font } from "@/theme";

const icon = (Icon: LucideIcon) =>
  function TabIcon({ color }: { color: unknown }) {
    return <Icon size={22} color={color as string} />;
  };

export default function TabsLayout() {
  const { user } = useSession();
  const team = useTeamAccess();
  const { count } = usePendingApprovals();
  const { bottom } = useSafeAreaInsets();
  // "My" pages show one's own records, so they need a linked employee record.
  const self = Boolean(user?.employeeId);

  // Signed in: this phone may be told about requests, and a tap opens the right page.
  const router = useRouter();
  useEffect(() => {
    void registerPush();
    return onPushTapped((screen) => router.push(screen === "approvals" ? "/approvals" : "/requests"));
  }, [user?.id, router]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.ink2,
        tabBarLabelStyle: { fontFamily: font.medium, fontSize: 11 },
        // Room for the label under the icon, plus the phone's own bottom bar.
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, height: 62 + bottom, paddingTop: 4, paddingBottom: 6 + bottom },
        tabBarBadgeStyle: { backgroundColor: colors.bad, fontFamily: font.semibold, fontSize: 10 },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon(House) }} />
      <Tabs.Protected guard={self}>
        <Tabs.Screen name="attendance" options={{ title: "Attendance", tabBarIcon: icon(CalendarCheck) }} />
        <Tabs.Screen name="requests" options={{ title: "Requests", tabBarIcon: icon(FileText) }} />
      </Tabs.Protected>
      <Tabs.Protected guard={team.any}>
        <Tabs.Screen name="team" options={{ title: "Team", tabBarIcon: icon(Users), tabBarBadge: count || undefined }} />
      </Tabs.Protected>
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon(Menu) }} />
    </Tabs>
  );
}
