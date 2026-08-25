// Shared authentication storage and header utilities

export interface AuthUser {
  _id?: string;
  id?: string;
  name: string;
  email: string;
  role: string;
  organization?: string;
  setupCompleted?: boolean;
  pendingAgentKey?: string;
}

export interface StoredUserSession {
  user?: AuthUser;
  token?: string;
  tokens?: {
    accessToken?: string;
  };
  organization?: string;
}

export const getStoredUserSession = (): StoredUserSession | null => {
  const raw = localStorage.getItem("user");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredUserSession;
  } catch {
    return null;
  }
};

export const getAuthToken = (): string => {
  const session = getStoredUserSession();
  return session?.token || session?.tokens?.accessToken || "";
};

export const getAuthHeaders = (includeJsonContentType = false): Record<string, string> => {
  const headers: Record<string, string> = {};
  if (includeJsonContentType) {
    headers["Content-Type"] = "application/json";
  }
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
};

export const getUserRole = (): string => {
  const session = getStoredUserSession();
  return session?.user?.role?.toLowerCase() || "";
};
