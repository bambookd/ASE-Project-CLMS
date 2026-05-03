import {
  createContext,
  useContext,
  useState,
  ReactNode,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { Alert } from "../data/mockData";
import { fetchAlerts, acknowledgeAlertApi } from "../api/alertApi";
import { useAuth } from "./AuthContext";
import { useChildren } from "./ChildrenContext";
import { toast } from "sonner";
import { Bell } from "lucide-react";
import { io, Socket } from "socket.io-client";

interface AlertsContextType {
  alerts: Alert[];
  addAlert: (alert: Alert) => void;
  updateAlert: (alertId: string, updates: Partial<Alert>) => void;
  acknowledgeAlert: (alertId: string) => void;
  unreadCount: number;
  getUnreadAlerts: () => Alert[];
}

const AlertsContext = createContext<AlertsContextType | undefined>(undefined);

export function AlertsProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const { children: appChildren } = useChildren();
  const [alerts, setAlerts] = useState<Alert[]>([]);

  const notifiedAlertIdsRef = useRef<Set<string>>(new Set());
  const joinedRoomsRef = useRef<Set<string>>(new Set());
  const socketRef = useRef<Socket | null>(null);

  const showToastForAlert = (alert: Alert) => {
    toast.error(alert.message, {
      icon: <Bell className="w-5 h-5" />,
      description: new Date(alert.timestamp).toLocaleTimeString(),
      duration: 6000,
      className: "bg-orange-50 border-orange-200",
    });
  };

  const normalizeAlert = (payload: any): Alert | null => {
    if (!payload) return null;

    const alertId = String(payload.id ?? payload.alert_id ?? "");
    const childId = String(payload.child_id ?? payload.childId ?? "");

    if (!alertId || !childId) {
      return null;
    }

    return {
      id: alertId,
      childId,
      type:
        payload.type ||
        (payload.alert_type === "device_offline" ? "sos" : "geofence"),
      message: payload.message || "",
      location: payload.location || { latitude: 0, longitude: 0 },
      timestamp: new Date(payload.timestamp || Date.now()),
      acknowledged: Boolean(payload.acknowledged ?? payload.is_acknowledged),
    };
  };

  const ingestAlert = useCallback(
    (incomingAlert: Alert) => {
      if (notifiedAlertIdsRef.current.has(incomingAlert.id)) {
        setAlerts((prev) =>
          prev.map((alert) =>
            alert.id === incomingAlert.id ? incomingAlert : alert,
          ),
        );
        return;
      }

      setAlerts((prev) => [incomingAlert, ...prev.filter((alert) => alert.id !== incomingAlert.id)]);

      if (!incomingAlert.acknowledged) {
        showToastForAlert(incomingAlert);
      }

      notifiedAlertIdsRef.current.add(incomingAlert.id);
    },
    [],
  );

  const loadAlerts = useCallback(async () => {
    if (!isAuthenticated) return;

    try {
      const data = await fetchAlerts();
      console.log(`[DEBUG-ALERTS] Loaded ${data.length} alerts from server.`);

      data.forEach((alert) => {
        if (!alert.acknowledged && !notifiedAlertIdsRef.current.has(alert.id)) {
          showToastForAlert(alert);
          notifiedAlertIdsRef.current.add(alert.id);
        }
      });

      setAlerts(data);
    } catch (err) {
      console.error("Failed to fetch alerts:", err);
    }
  }, [isAuthenticated]);

  // Load alerts on mount
  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  // "Fast Lane" Polling: Check for emergency alerts every 2 seconds for a real-time feel
  useEffect(() => {
    if (!isAuthenticated) return;

    const interval = setInterval(() => {
      // We perform a focused check for the latest alerts
      loadAlerts();
    }, 2000);

    return () => clearInterval(interval);
  }, [isAuthenticated, loadAlerts]);

  useEffect(() => {
    alerts.forEach((alert) => {
      const alreadyNotified = notifiedAlertIdsRef.current.has(alert.id);

      if (!alert.acknowledged && !alreadyNotified) {
        showToastForAlert(alert);
        notifiedAlertIdsRef.current.add(alert.id);
      }
    });
  }, [alerts]);

  useEffect(() => {
    if (!isAuthenticated) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      joinedRoomsRef.current.clear();
      // Clear alerts and notification state when logging out
      setAlerts([]);
      notifiedAlertIdsRef.current.clear();
      return;
    }

    if (!socketRef.current) {
      socketRef.current = io("http://localhost:5000", {
        transports: ["websocket"],
      });
    }

    const socket = socketRef.current;

    const handleAlertEvent = (payload: unknown) => {
      const normalizedAlert = normalizeAlert(payload);

      if (normalizedAlert) {
        ingestAlert(normalizedAlert);
      }
    };

    socket.on("SAFE_ZONE_ALERT", handleAlertEvent);
    socket.on("DEVICE_OFFLINE_ALERT", handleAlertEvent);

    return () => {
      socket.off("SAFE_ZONE_ALERT", handleAlertEvent);
      socket.off("DEVICE_OFFLINE_ALERT", handleAlertEvent);
    };
  }, [ingestAlert, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !socketRef.current) {
      return;
    }

    appChildren.forEach((child) => {
      const roomName = `child_${child.id}_room`;

      if (joinedRoomsRef.current.has(roomName)) {
        return;
      }

      socketRef.current?.emit("join_child_room", child.id);
      joinedRoomsRef.current.add(roomName);
    });
  }, [appChildren, isAuthenticated]);

  const addAlert = (alert: Alert) => {
    ingestAlert(alert);
  };

  const updateAlert = (alertId: string, updates: Partial<Alert>) => {
    setAlerts((prev) =>
      prev.map((alert) =>
        alert.id === alertId ? { ...alert, ...updates } : alert,
      ),
    );
  };

  const acknowledgeAlert = async (alertId: string) => {
    // Optimistically update the UI
    setAlerts((prev) =>
      prev.map((alert) =>
        alert.id === alertId ? { ...alert, acknowledged: true } : alert,
      ),
    );

    try {
      await acknowledgeAlertApi(alertId);
    } catch (err) {
      console.error("Failed to acknowledge alert:", err);
      // Revert on failure
      setAlerts((prev) =>
        prev.map((alert) =>
          alert.id === alertId ? { ...alert, acknowledged: false } : alert,
        ),
      );
    }
  };

  const getUnreadAlerts = () => {
    return alerts.filter((alert) => !alert.acknowledged);
  };

  const unreadCount = getUnreadAlerts().length;

  return (
    <AlertsContext.Provider
      value={{
        alerts,
        addAlert,
        updateAlert,
        acknowledgeAlert,
        unreadCount,
        getUnreadAlerts,
      }}
    >
      {children}
    </AlertsContext.Provider>
  );
}

export function useAlerts() {
  const context = useContext(AlertsContext);
  if (context === undefined) {
    throw new Error("useAlerts must be used within an AlertsProvider");
  }
  return context;
}
