import api from "./axios";
import { Child } from "../data/mockData";

export const fetchDevices = async (): Promise<Child[]> => {
  const response = await api.get("/api/devices");
  // Backend returns { data: Child[] }
  return response.data.data;
};

export const createDevice = async (name: string, deviceToken: string): Promise<Child> => {
  const response = await api.post("/api/devices", {
    name,
    device_token: deviceToken,
  });
  return response.data.data;
};

export const toggleProtectionApi = async (id: string, isProtected: boolean): Promise<Child> => {
  const response = await api.put(`/api/devices/${id}/protection`, { isProtected });
  return response.data.data;
};
