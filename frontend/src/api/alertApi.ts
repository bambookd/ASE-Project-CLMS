import api from "./axios";
import { Alert } from "../data/mockData";

type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

// Simplified mapping because the backend AlertController already maps its rows to the frontend format
const mapAlertRow = (a: any): Alert => ({
  id: String(a.id),
  childId: String(a.childId || a.child_id),
  type: a.type || (a.alert_type === "zone_exit" ? "geofence" : "sos"),
  message: a.message || "",
  location: a.location || { latitude: 0, longitude: 0 },
  timestamp: new Date(a.timestamp),
  acknowledged: Boolean(a.acknowledged ?? a.is_acknowledged),
});

export const fetchAlerts = async (): Promise<Alert[]> => {
  const response = await api.get<ApiEnvelope<any>>("/api/alerts");
  // Handle both { data: [...] } and direct array responses
  const raw = Array.isArray(response.data) ? response.data : (response.data.data || []);
  return raw.map(mapAlertRow);
};

export const acknowledgeAlertApi = async (alertId: string): Promise<void> => {
  await api.put(`/api/alerts/${alertId}/acknowledge`);
};
