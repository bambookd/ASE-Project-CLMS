import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  useCallback,
  useRef,
} from "react";
import { Child } from "../data/mockData";
import { fetchDevices, createDevice as createDeviceApi, toggleProtectionApi } from "../api/deviceApi";
import { useAuth } from "./AuthContext";

interface ChildrenContextType {
  children: Child[];
  isLoading: boolean;
  error: string | null;
  refreshChildren: () => Promise<void>;
  addChild: (name: string, deviceToken: string) => Promise<Child | null>;
  toggleProtection: (id: string, isProtected: boolean) => Promise<void>;
  updatingProtectionId: string | null;
}

const ChildrenContext = createContext<ChildrenContextType | undefined>(
  undefined,
);

export function ChildrenProvider({ children: reactChildren }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [children, setChildren] = useState<Child[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatingProtectionId, setUpdatingProtectionId] = useState<string | null>(null);
  const pendingProtectionChangesRef = useRef<Map<string, boolean>>(new Map());

  const refreshChildren = useCallback(async () => {
    if (!isAuthenticated) return;

    setIsLoading(true);
    setError(null);

    try {
      const data = await fetchDevices();
      setChildren(
        data.map((child) => {
          const pendingProtection = pendingProtectionChangesRef.current.get(child.id);
          return pendingProtection === undefined
            ? child
            : { ...child, isProtected: pendingProtection };
        }),
      );
    } catch (err) {
      console.error("Failed to fetch children:", err);
      setError("Failed to load children devices.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  // Fetch on mount and when auth state changes
  useEffect(() => {
    refreshChildren();
  }, [refreshChildren]);

  // Clear children state when user logs out to avoid showing previous account data briefly
  useEffect(() => {
    if (!isAuthenticated) {
      setChildren([]);
      setError(null);
      setIsLoading(false);
      pendingProtectionChangesRef.current.clear();
      setUpdatingProtectionId(null);
    }
  }, [isAuthenticated]);

  // Auto-refresh every 15 seconds for live Traccar locations
  useEffect(() => {
    if (!isAuthenticated) return;

    const interval = setInterval(() => {
      refreshChildren();
    }, 15000);

    return () => clearInterval(interval);
  }, [isAuthenticated, refreshChildren]);

  const addChild = async (name: string, deviceToken: string): Promise<Child | null> => {
    try {
      const newChild = await createDeviceApi(name, deviceToken);
      // Refresh the full list to get consistent data
      await refreshChildren();
      return newChild;
    } catch (err) {
      console.error("Failed to add child:", err);
      return null;
    }
  };

  const toggleProtection = async (id: string, isProtected: boolean): Promise<void> => {
    const previousChildren = children;

    setUpdatingProtectionId(id);
    pendingProtectionChangesRef.current.set(id, isProtected);
    setChildren((prev) =>
      prev.map((child) =>
        child.id === id ? { ...child, isProtected } : child,
      ),
    );

    try {
      await toggleProtectionApi(id, isProtected);
      await refreshChildren();
    } catch (err) {
      console.error("Failed to toggle protection:", err);
      pendingProtectionChangesRef.current.delete(id);
      setChildren(previousChildren);
    } finally {
      pendingProtectionChangesRef.current.delete(id);
      setUpdatingProtectionId(null);
    }
  };

  return (
    <ChildrenContext.Provider
      value={{
        children,
        isLoading,
        error,
        refreshChildren,
        addChild,
        toggleProtection,
        updatingProtectionId,
      }}
    >
      {reactChildren}
    </ChildrenContext.Provider>
  );
}

export function useChildren() {
  const context = useContext(ChildrenContext);
  if (context === undefined) {
    throw new Error("useChildren must be used within a ChildrenProvider");
  }
  return context;
}
