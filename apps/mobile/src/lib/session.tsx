import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import type { AuthUser, CompanyChoice } from "@biometric/shared";
import { ApiError, DEFAULT_SERVER, api, apiConfig, errorMessage } from "./api";
import { setHour12 } from "./format";
import { unregisterPush } from "./push";
import { KEYS, storage } from "./storage";

interface LoginResponse {
  user?: AuthUser;
  accessToken?: string;
  companies?: CompanyChoice[];
  twoStep?: { ticket: string };
}

/** What sign-in still needs: a company to be picked, or the code from the authenticator app. */
export type SignInStep = { companies: CompanyChoice[] } | { ticket: string } | null;

type Status = "loading" | "signedOut" | "signedIn" | "offline";

interface Session {
  status: Status;
  user: AuthUser | null;
  /** Why the saved sign-in could not be checked (status "offline"). */
  problem: string | null;
  server: string;
  setServer: (url: string) => Promise<void>;
  signIn: (input: { identifier: string; password: string; companyId?: string }) => Promise<SignInStep>;
  signInWithCode: (ticket: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
  retry: () => void;
}

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession needs SessionProvider");
  return value;
}

export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [server, setServerState] = useState(DEFAULT_SERVER);
  const signedIn = useRef(false);

  const accept = useCallback((next: AuthUser) => {
    signedIn.current = true;
    setHour12(next.timeFormat !== "24h");
    setUser(next);
    setStatus("signedIn");
  }, []);

  /** Forgets the session on this phone, including everything loaded with it. */
  const clear = useCallback(async () => {
    signedIn.current = false;
    apiConfig.setToken(null);
    await storage.set(KEYS.token, null);
    queryClient.clear();
    setUser(null);
    setStatus("signedOut");
  }, [queryClient]);

  const check = useCallback(async () => {
    try {
      const { user: me } = await api<{ user: AuthUser }>("/auth/me");
      accept(me);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await clear();
      // Keep the saved session when the server cannot be reached.
      else if (!signedIn.current) {
        setProblem(errorMessage(error));
        setStatus("offline");
      }
    }
  }, [accept, clear]);

  useEffect(() => {
    apiConfig.setSignedOutHandler(() => void clear());
    return () => apiConfig.setSignedOutHandler(null);
  }, [clear]);

  useEffect(() => {
    void (async () => {
      const [savedServer, savedToken] = await Promise.all([storage.get(KEYS.server), storage.get(KEYS.token)]);
      if (savedServer) {
        apiConfig.setServer(savedServer);
        setServerState(savedServer);
      }
      if (!savedToken) return setStatus("signedOut");
      apiConfig.setToken(savedToken);
      await check();
    })().catch(() => void clear());
  }, [check, clear]);

  // Rights can change while the app is open: read them again on coming back, like the web app does.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && signedIn.current) void check();
    });
    return () => sub.remove();
  }, [check]);

  const finish = useCallback(
    async (response: LoginResponse) => {
      if (!response.user) return;
      if (!response.accessToken) {
        throw new Error("This server is too old for the app. Ask your administrator to update BioTrack.");
      }
      apiConfig.setToken(response.accessToken);
      await storage.set(KEYS.token, response.accessToken);
      // The sign-in answer is shorter than the profile: read the full one.
      const { user: me } = await api<{ user: AuthUser }>("/auth/me");
      accept({ ...response.user, ...me });
    },
    [accept]
  );

  const value = useMemo<Session>(
    () => ({
      status,
      user,
      problem,
      server,
      async setServer(url) {
        // A token belongs to one server and is never sent to another.
        await clear();
        apiConfig.setServer(url);
        setServerState(url);
        await storage.set(KEYS.server, url === DEFAULT_SERVER ? null : url);
      },
      async signIn(input) {
        const response = await api<LoginResponse>("/auth/login", { method: "POST", body: { ...input, rememberMe: true } });
        if (response.companies) return { companies: response.companies };
        if (response.twoStep) return { ticket: response.twoStep.ticket };
        await finish(response);
        return null;
      },
      async signInWithCode(ticket, code) {
        await finish(await api<LoginResponse>("/auth/login/two-step", { method: "POST", body: { ticket, code, rememberMe: true } }));
      },
      async signOut() {
        // Sign out on this phone even when the server cannot be told.
        await unregisterPush();
        await api("/auth/logout", { method: "POST" }).catch(() => undefined);
        await clear();
      },
      retry() {
        setStatus("loading");
        void check();
      },
    }),
    [status, user, problem, server, clear, finish, check]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
};
