import React, { createContext, useContext, useState, useEffect } from "react";
import { authApi, type AuthApiResponse } from "../services/auth.service";
import { ApiError } from "@/lib/api-client";
import type { AuthUser, CompanyChoice, LoginInput } from "@biometric/shared";
import { setTimeFormat } from "@biometric/ui";
import { tr } from "@/i18n";

/** How often the signed-in person's permissions are re-read while the tab is open. */
const PROFILE_REFRESH_MS = 2 * 60_000;

interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  /** Checking for a saved session, or signing out. */
  isLoading: boolean;
  /** A sign-in is on its way. */
  isSigningIn: boolean;
  error: string | null;
  /** Resolves to what is still needed (a company to pick, or a code), or null when signed in. */
  login: (credentials: LoginInput) => Promise<NextSignInStep | null>;
  /** The second step of an account with two-step sign-in. */
  verifyCode: (ticket: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export type NextSignInStep = { companies: CompanyChoice[] } | { ticket: string };

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<AuthUser | null>(null);

  // The account's saved time format wins over what this browser remembered.
  useEffect(() => {
    if (user?.timeFormat) setTimeFormat(user.timeFormat);
  }, [user?.timeFormat]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check current session from HTTP-Only cookie on mount
  useEffect(() => {
    async function checkSession() {
      try {
        const { user } = await authApi.getProfile();
        setUser(user);
      } catch {
        // No active session or cookie expired
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    }

    checkSession();
  }, []);

  // Keep the signed-in person's role, permissions and data access current: when an admin
  // changes them, the menu and buttons follow without a reload. Checked when the tab comes
  // back into view and every few minutes; the state only changes when something did.
  const signedIn = user !== null;
  useEffect(() => {
    if (!signedIn) return;
    let stopped = false;
    const refresh = async () => {
      try {
        const { user: fresh } = await authApi.getProfile();
        if (stopped) return;
        setUser((current) => (JSON.stringify(current) === JSON.stringify(fresh) ? current : fresh));
      } catch (err) {
        // Signed out elsewhere, or the account was switched off: leave the app.
        if (!stopped && err instanceof ApiError && err.status === 401) setUser(null);
        // Network trouble: keep what we have and try again later.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, PROFILE_REFRESH_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [signedIn]);

  /** Runs one sign-in request: signs in when it returns the user, else says what is still needed. */
  const signIn = async (request: () => Promise<AuthApiResponse>): Promise<NextSignInStep | null> => {
    setIsSigningIn(true);
    setError(null);
    try {
      const response = await request();
      if (response.twoStep) return { ticket: response.twoStep.ticket };
      if (!response.user) return response.companies ? { companies: response.companies } : null;
      setUser(response.user);
      return null;
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : tr("Failed to log in"));
      throw err;
    } finally {
      setIsSigningIn(false);
    }
  };

  const login = (credentials: LoginInput) => signIn(() => authApi.login(credentials));
  const verifyCode = async (ticket: string, code: string) => {
    await signIn(() => authApi.loginTwoStep(ticket, code));
  };

  const logout = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await authApi.logout();
      setUser(null);
    } catch (err: any) {
      setError(err.message || tr("Failed to log out"));
    } finally {
      setIsLoading(false);
    }
  };

  const clearError = () => setError(null);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        isSigningIn,
        error,
        login,
        verifyCode,
        logout,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
