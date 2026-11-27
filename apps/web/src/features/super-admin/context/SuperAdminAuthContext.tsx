import React, { createContext, useContext, useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { superAdminApi, type SuperAdminUser } from "../services/super-admin.service";

interface SuperAdminAuthContextType {
  admin: SuperAdminUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (credentials: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const SuperAdminAuthContext = createContext<SuperAdminAuthContextType | undefined>(undefined);

export const SuperAdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [admin, setAdmin] = useState<SuperAdminUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Company pages have nothing to do with the console, so they do not ask whether it is signed in.
  const inConsole = useLocation().pathname.startsWith("/super-admin");

  useEffect(() => {
    if (!inConsole) return;
    async function checkSession() {
      try {
        const { admin } = await superAdminApi.getProfile();
        setAdmin(admin);
      } catch {
        setAdmin(null);
      } finally {
        setIsLoading(false);
      }
    }

    checkSession();
  }, [inConsole]);

  const login = async (credentials: { email: string; password: string }) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await superAdminApi.login(credentials);
      setAdmin(response.admin);
    } catch (err: any) {
      const msg = err.message || "Super Admin authentication failed";
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    try {
      await superAdminApi.logout();
      setAdmin(null);
    } finally {
      setIsLoading(false);
    }
  };

  const clearError = () => setError(null);

  return (
    <SuperAdminAuthContext.Provider
      value={{
        admin,
        isAuthenticated: !!admin,
        isLoading,
        error,
        login,
        logout,
        clearError,
      }}
    >
      {children}
    </SuperAdminAuthContext.Provider>
  );
};

export const useSuperAdminAuth = (): SuperAdminAuthContextType => {
  const context = useContext(SuperAdminAuthContext);
  if (!context) {
    throw new Error("useSuperAdminAuth must be used within a SuperAdminAuthProvider");
  }
  return context;
};

