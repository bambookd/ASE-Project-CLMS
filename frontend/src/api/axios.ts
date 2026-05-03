import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

const TOKEN_STORAGE_KEY = "clms_token";

export const api = axios.create({
  baseURL: "http://localhost:5000",
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);

  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.location.href = "/";
    }

    return Promise.reject(error);
  }
);

export default api;
