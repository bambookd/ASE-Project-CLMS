import api from "./axios";
import { Alert, Child } from "../data/mockData";
import type { SafeZone as SafeZoneState } from "../context/SafeZonesContext";

type ApiEnvelope<T> = {
    success: boolean;
    data: T;
};

type LoginResponseData = {
    token: string;
    message: string;
    user: {
        id: string | number;
        email: string;
        role: "parent" | "admin";
        name?: string;
    };
};

// Simplified mapping because the backend BoundaryController already maps its rows
const mapSafeZoneRow = (zone: any): SafeZoneState => {
    const createdAtValue = zone.createdAt ?? zone.created_at ?? new Date().toISOString();

    return {
        id: String(zone.id),
        childId: String(zone.childId || zone.child_id),
        name: zone.name || "Safe Zone",
        latitude: Number(zone.latitude) || 0,
        longitude: Number(zone.longitude) || 0,
        radius: Number(zone.radius || zone.radius_meters) || 0,
        shape: zone.shape === "circle" || zone.zone_type === "radius" ? "circle" : "polygon",
        active: zone.active !== false,
        points: zone.points,
        createdAt: new Date(createdAtValue).toISOString(),
    };
};

export const loginApi = async (
    email: string,
    password: string,
): Promise<LoginResponseData> => {
    const response = await api.post<LoginResponseData>("/api/auth/login", {
        email,
        password,
    });
    return response.data;
};

export const getSafeZonesApi = async (childId: string): Promise<SafeZoneState[]> => {
    const response = await api.get<ApiEnvelope<any[]>>(`/api/boundaries/${childId}`);
    const data = response.data.data;
    const zones = Array.isArray(data) ? data : (data ? [data] : []);
    return zones.map(mapSafeZoneRow);
};

export const upsertSafeZoneApi = async (childId: string, payload: any): Promise<SafeZoneState> => {
    const response = await api.post<ApiEnvelope<any>>(`/api/boundaries/${childId}`, payload);
    return mapSafeZoneRow(response.data.data);
};

export const deleteSafeZoneApi = async (childId: string, zoneId: string): Promise<void> => {
    await api.delete(`/api/boundaries/${childId}/${zoneId}`);
};