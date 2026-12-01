import React, { useState } from "react";
import { Switch, View } from "react-native";
import { useRouter } from "expo-router";
import Constants from "expo-constants";
import { CalendarDays, Fingerprint, KeyRound, LogOut, Palmtree, ScanFace } from "lucide-react-native";
import { useAppLock } from "@/components/AppLock";
import { FaceAgreement } from "@/components/FaceAgreement";
import { BrandLogo } from "@/components/Logo";
import { Button, Card, ListCard, Notice, Row, Screen, Sheet, T } from "@/components/ui";
import { useSession } from "@/lib/session";
import { colors } from "@/theme";

const ROLE_LABEL = { COMPANY_ADMIN: "Company Admin", HR_ADMIN: "HR Admin", BRANCH_ADMIN: "Branch Admin", MANAGER: "Manager", EMPLOYEE: "Employee" } as const;

export default function More() {
  const router = useRouter();
  const { user, server, signOut } = useSession();
  const lock = useAppLock();
  const [lockProblem, setLockProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [leaving, setLeaving] = useState(false);

  return (
    <Screen tab title="More">
      <Card>
        <T size={16} weight="semibold">
          {user?.name || user?.email || user?.username}
        </T>
        <T size={13} color={colors.ink2}>
          {[user?.customRoleName ?? (user ? ROLE_LABEL[user.role] : null), user?.name ? user.email : null].filter(Boolean).join(" · ")}
        </T>
      </Card>

      {user?.employeeId && (
        <ListCard>
          <Row icon={Fingerprint} title="My punches" subtitle="Every scan on the machines and the app" onPress={() => router.push("/punches")} />
          <Row icon={CalendarDays} title="My shifts" subtitle="Which shift you work on each day" onPress={() => router.push("/shifts")} />
          <Row icon={Palmtree} title="My leave" subtitle="Balances for the year" onPress={() => router.push("/leave")} />
        </ListCard>
      )}

      <ListCard>
        <Row icon={KeyRound} title="Change password" onPress={() => router.push("/password")} />
        <Row
          icon={ScanFace}
          title="App lock"
          subtitle={lock.available ? "Ask for fingerprint, face or passcode" : "Set a screen lock on this phone first"}
          right={
            <Switch
              accessibilityLabel="App lock"
              value={lock.enabled}
              disabled={!lock.available}
              trackColor={{ true: colors.primary }}
              onValueChange={(on) => void lock.setEnabled(on).then(setLockProblem, () => setLockProblem("Could not change the app lock."))}
            />
          }
        />
      </ListCard>
      <Notice message={lockProblem} />

      {user?.employeeId && <FaceAgreement />}

      <Button label="Sign out" icon={LogOut} variant="outline" onPress={() => setConfirming(true)} />

      <View style={{ alignItems: "center", gap: 4, paddingTop: 12 }}>
        <BrandLogo height={36} />
        <T size={12} color={colors.ink3}>
          Version {Constants.expoConfig?.version} · {server.replace(/^https?:\/\//, "").replace(/\/api$/, "")}
        </T>
      </View>

      <Sheet visible={confirming} title="Sign out?" onClose={() => setConfirming(false)}>
        <T color={colors.ink2}>You will need your email and password to sign in again.</T>
        <Button
          label="Sign out"
          variant="danger"
          loading={leaving}
          onPress={() => {
            setLeaving(true);
            void signOut();
          }}
        />
        <Button label="Cancel" variant="outline" onPress={() => setConfirming(false)} />
      </Sheet>
    </Screen>
  );
}
