import React, { useEffect } from "react";
import { AppState, View } from "react-native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from "@expo-google-fonts/inter";
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WifiOff } from "lucide-react-native";
import { AppLock } from "@/components/AppLock";
import { LocationGate } from "@/components/LocationGate";
import { BrandLogo } from "@/components/Logo";
import { Button, Card, Empty } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { SessionProvider, useSession } from "@/lib/session";
import { colors } from "@/theme";

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // A refusal (4xx) will be refused again; only retry what may pass.
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

// Coming back to the app counts as looking at the screen again.
AppState.addEventListener("change", (state) => focusManager.setFocused(state === "active"));

const Routes: React.FC = () => {
  const { status, problem, retry, signOut } = useSession();

  if (status === "loading" || status === "offline") {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.page, justifyContent: "center", padding: 24, gap: 24 }}>
        <View style={{ alignItems: "center" }}>
          <BrandLogo height={60} />
        </View>
        {status === "offline" && (
          <Card>
            <Empty icon={WifiOff} title="Cannot reach the server" description={problem ?? undefined} />
            <Button label="Try again" onPress={retry} />
            <Button label="Sign out" variant="ghost" onPress={() => void signOut()} />
          </Card>
        )}
      </SafeAreaView>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.page } }}>
      <Stack.Protected guard={status === "signedIn"}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="punches" />
        <Stack.Screen name="shifts" />
        <Stack.Screen name="leave" />
        <Stack.Screen name="password" />
        <Stack.Screen name="approvals" />
        <Stack.Screen name="punch-map" />
        <Stack.Screen name="people" />
        <Stack.Screen name="employee/[id]" />
        <Stack.Screen name="reports/index" />
        <Stack.Screen name="reports/[kind]" />
        <Stack.Screen name="day/[date]" />
        <Stack.Screen name="request/new" />
        <Stack.Screen name="request/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={status === "signedOut"}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const ready = fontsLoaded || Boolean(fontError);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <AppLock>
            <StatusBar style="dark" />
            <LocationGate>
              <Routes />
            </LocationGate>
          </AppLock>
        </SessionProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
