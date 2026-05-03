import { createContext, useContext, useState, ReactNode, useEffect } from "react";
import { useAuth } from "./AuthContext";
import { getSafeZonesApi, upsertSafeZoneApi, deleteSafeZoneApi } from "../api/clmsAPI";

export interface SafeZone {
  id: string;
  childId: string;
  name: string;
  latitude: number;
  longitude: number;
  radius: number;
  shape?: "circle" | "polygon" | "rectangle";
  active: boolean;
  points?: [number, number][];
  width?: number;
  height?: number;
  createdAt: string;
}

interface SafeZonesContextType {
  safeZones: SafeZone[];
  isLoading: boolean;
  loading: boolean;
  error: string | null;
  deletingZoneId: string | null;
  fetchSafeZones: (childId: string) => Promise<void>;
  addSafeZone: (zone: Omit<SafeZone, "id" | "createdAt" | "active">) => Promise<SafeZone>;
  updateSafeZone: (zoneId: string, updates: Partial<SafeZone>) => Promise<void>;
  deleteSafeZone: (childId: string, zoneId: string) => Promise<void>;
  toggleZoneStatus: (childId: string, zoneId: string) => Promise<void>;
}

const SafeZonesContext = createContext<SafeZonesContextType | undefined>(undefined);

export function SafeZonesProvider({ children }: { children: ReactNode }) {
  const [safeZones, setSafeZones] = useState<SafeZone[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingZoneId, setDeletingZoneId] = useState<string | null>(null);
  const { isAuthenticated } = useAuth();

  // Clear safe zones when user logs out to avoid showing previous account's zones briefly
  useEffect(() => {
    if (!isAuthenticated) {
      setSafeZones([]);
      setError(null);
      setIsLoading(false);
      setDeletingZoneId(null);
    }
  }, [isAuthenticated]);

  const fetchSafeZones = async (childId: string) => {
    if (!isAuthenticated || !childId) return;
    setIsLoading(true);
    setError(null);
    try {
      const fetchedZones = await getSafeZonesApi(childId);
      setSafeZones(prev => {
        const otherZones = prev.filter(z => z.childId !== childId);
        return [...otherZones, ...fetchedZones];
      });
    } catch (err) {
      setError("Failed to fetch safe zones.");
    } finally {
      setIsLoading(false);
    }
  };

  const addSafeZone = async (zoneData: Omit<SafeZone, "id" | "createdAt" | "active">): Promise<SafeZone> => {
    if (!isAuthenticated) throw new Error("Not authenticated");
    setIsLoading(true);
    setError(null);
    try {
      const payload = {
        name: zoneData.name,
        zone_type: zoneData.shape === 'circle' ? 'radius' : 'polygon',
        center_lat: zoneData.latitude,
        center_lng: zoneData.longitude,
        radius_meters: zoneData.radius,
        coordinates: zoneData.points,
        active: true
      };

      // 1. Save the new zone directly
      const result = await upsertSafeZoneApi(zoneData.childId, payload);

      // 2. Fetch all zones to ensure we have the absolute state from DB (and others are deactivated if DB handles it, or we handle it locally)
      const freshZones = await getSafeZonesApi(zoneData.childId);

      // If DB doesn't deactivate others automatically, we'll need to do it here locally for UI consistency
      // But the single-choice logic should hold next time we switch.
      // For now, let's enforce local single-active
      const mappedZones = freshZones.map(z => ({
        ...z,
        active: z.id === result.id
      }));

      setSafeZones(prev => [
        ...prev.filter(z => z.childId !== zoneData.childId),
        ...mappedZones
      ]);

      return result;
    } catch (err) {
      setError("Failed to add safe zone.");
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const updateSafeZone = async (zoneId: string, updates: Partial<SafeZone>) => {
    if (!isAuthenticated) return;
    try {
      const existingZone = safeZones.find(z => z.id === zoneId);
      if (!existingZone) return;

      const payload = {
        id: zoneId,
        name: updates.name ?? existingZone.name,
        active: updates.active ?? existingZone.active,
        zone_type: existingZone.shape === 'circle' ? 'radius' : 'polygon',
        center_lat: updates.latitude ?? existingZone.latitude,
        center_lng: updates.longitude ?? existingZone.longitude,
        radius_meters: updates.radius ?? existingZone.radius,
        coordinates: updates.points ?? existingZone.points
      };

      const result = await upsertSafeZoneApi(existingZone.childId, payload);
      setSafeZones(prev => prev.map(z => z.id === zoneId ? result : z));
    } catch (err) {
      setError("Failed to update safe zone.");
    }
  };

  const deleteSafeZone = async (childId: string, zoneId: string) => {
    if (!isAuthenticated) return;

    const previousZones = safeZones;
    setDeletingZoneId(zoneId);
    setSafeZones((prev) => prev.filter((zone) => zone.id !== zoneId));

    try {
      await deleteSafeZoneApi(childId, zoneId);
      await fetchSafeZones(childId);
    } catch (err) {
      setError("Failed to delete safe zone.");
      setSafeZones(previousZones);
      throw err;
    } finally {
      setDeletingZoneId(null);
    }
  };

  const toggleZoneStatus = async (childId: string, zoneId: string) => {
    if (!isAuthenticated) return;
    const targetZone = safeZones.find(z => z.id === zoneId);
    if (!targetZone) return;

    if (targetZone.active && safeZones.filter(z => z.childId === targetZone.childId && z.active).length === 1) return;

    const oldZonesState = [...safeZones];
    // Optimistic Update
    setSafeZones(prev => prev.map(z => {
      if (z.childId === targetZone.childId) {
        return { ...z, active: z.id === zoneId };
      }
      return z;
    }));

    try {
      // Switch logic: Deactivate all others, activate this one
      const others = safeZones.filter(z => z.childId === targetZone.childId && z.id !== zoneId);
      for (const zone of others) {
        if (zone.active) await updateSafeZone(zone.id, { active: false });
      }
      await updateSafeZone(zoneId, { active: true });
    } catch (err) {
      setError("Switch failed. Reverting.");
      setSafeZones(oldZonesState);
    }
  };

  return (
    <SafeZonesContext.Provider
      value={{
        safeZones,
        isLoading,
        loading: isLoading,
        error,
        deletingZoneId,
        fetchSafeZones,
        addSafeZone,
        updateSafeZone,
        deleteSafeZone,
        toggleZoneStatus,
      }}
    >
      {children}
    </SafeZonesContext.Provider>
  );
}

export function useSafeZones() {
  const context = useContext(SafeZonesContext);
  if (context === undefined) {
    throw new Error("useSafeZones must be used within a SafeZonesProvider");
  }
  return context;
}
