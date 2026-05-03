import { createContext, useContext, useState, ReactNode } from "react";
import { loginApi } from "../api/clmsAPI";

interface User {
  id: string;
  email: string;
  name: string;
  role: "parent" | "admin";
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<boolean>;
  setAuthToken: (token: string) => void;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_STORAGE_KEY = "clms_token";

const decodeBase64UrlUtf8 = (value: string) => {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const binaryString = atob(padded);
  const bytes = Uint8Array.from(binaryString, (character) => character.charCodeAt(0));

  return new TextDecoder().decode(bytes);
};

const decodeJwtPayload = (token: string) => {
  const payload = token.split(".")[1];

  if (!payload) {
    return null;
  }

  try {
    const json = decodeBase64UrlUtf8(payload);
    return JSON.parse(json) as {
      id?: string | number;
      email?: string;
      name?: string;
      role?: "parent" | "admin";
    };
  } catch {
    return null;
  }
};

const buildUserFromToken = (token: string): User | null => {
  const payload = decodeJwtPayload(token);

  if (!payload?.email) {
    return null;
  }

  return {
    id: String(payload.id ?? payload.email),
    email: payload.email,
    name: payload.name || payload.email,
    role: payload.role === "admin" ? "admin" : "parent",
  };
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);

    if (!storedToken) {
      return null;
    }

    return buildUserFromToken(storedToken);
  });

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const data = await loginApi(email, password);
      const token = data.token;

      if (token) {
        localStorage.setItem(TOKEN_STORAGE_KEY, token);
        const nextUser = buildUserFromToken(token);
        setUser(nextUser);
        return true;
      }

      return false;
    } catch (err) {
      console.error("Login failed:", err);
      return false;
    }
  };

  const setAuthToken = (token: string) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    const nextUser = buildUserFromToken(token);
    setUser(nextUser);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, login, setAuthToken, logout, isAuthenticated: !!user }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
