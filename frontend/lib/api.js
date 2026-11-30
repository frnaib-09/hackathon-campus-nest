import axios from "axios";

const TOKEN_KEY = "cn_token";

export const tokenStore = {
  get() {
    try {
      return window.localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      window.localStorage.setItem(TOKEN_KEY, token);
    } catch {}
  },
  clear() {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch {}
  },
};

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api",
  headers: { Accept: "application/json" },
});

api.interceptors.request.use((config) => {
  const token = typeof window !== "undefined" ? tokenStore.get() : null;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Turns an axios error into { message, fields } so forms can show errors next to inputs.
export function readApiError(error) {
  const data = error?.response?.data;
  if (error?.response?.status === 422 && data?.errors) {
    const fields = Object.fromEntries(Object.entries(data.errors).map(([k, v]) => [k, v[0]]));
    return { message: null, fields };
  }
  if (error?.response?.status === 409) {
    return { message: data?.message, fields: {}, conflicts: data?.conflicts ?? [] };
  }
  if (error?.response?.status === 401) {
    return { message: "Your session has ended. Please sign in again.", fields: {} };
  }
  if (error?.response?.status === 429) {
    return { message: "Too many attempts. Please wait a minute and try again.", fields: {} };
  }
  if (!error?.response) {
    return { message: "Can't reach the server. Make sure the backend is running.", fields: {} };
  }
  return { message: data?.message || "Something went wrong. Please try again.", fields: {} };
}
