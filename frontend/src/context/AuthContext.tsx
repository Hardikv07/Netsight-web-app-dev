import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react";
import { AuthUser, getStoredUserSession } from "../utils/auth";

interface AuthContextValue {
  user: AuthUser | null;
  refreshUser: () => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUserSession()?.user ?? null);

  const refreshUser = useCallback(() => {
    setUser(getStoredUserSession()?.user ?? null);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    setUser(null);
  }, []);

  useEffect(() => {
    const handleStorage = () => refreshUser();
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [refreshUser]);

  return (
    <AuthContext.Provider value={{ user, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
