/**
 * Client API pour communiquer avec le backend FITZONE.
 * Utilise le token JWT stocké dans localStorage pour les requêtes authentifiées.
 */

const envApiUrl =
  typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL
    ? String(import.meta.env.VITE_API_URL)
    : "";

// Accept both values with or without /api, and keep a safe local fallback.
const rawApiUrl = (envApiUrl || "http://localhost:3000/api").trim().replace(/\/+$/, "");
const BASE_URL = /\/api$/i.test(rawApiUrl) ? rawApiUrl : `${rawApiUrl}/api`;
export const apiBaseUrl = BASE_URL;
const PUBLIC_BASE_URL = BASE_URL.replace(/\/api$/i, "");

const normalizeApiPath = (path: string): string => {
  if (!path) return "";
  if (path === "/api") return "";
  if (path.startsWith("/api/")) return path.slice(4);
  if (path.startsWith("api/")) return `/${path.slice(4)}`;
  return path.startsWith("/") ? path : `/${path}`;
};

/** URL absolue pour afficher ou télécharger un document uploadé (ex: /uploads/photos/xxx.jpg) */
export function getDocumentUrl(path: string | null | undefined): string {
  if (!path) return "";
  return path.startsWith("http") ? path : `${PUBLIC_BASE_URL}${path}`;
}

const TOKEN_KEY = "fitzone_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

/** Vérifie si le token JWT est expiré (sans vérifier la signature). */
export function isTokenExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split(".")[1] ?? "{}"));
    const exp = payload.exp as number | undefined;
    if (!exp) return false;
    return Date.now() >= exp * 1000;
  } catch {
    return true;
  }
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  error?: string;
  data?: T;
  [key: string]: unknown;
}

async function request<T = unknown>(
  path: string,
  options: RequestInit & { body?: object } = {}
): Promise<ApiResponse<T> & T> {
  const { body, ...fetchOptions } = options;
  const url = path.startsWith("http") ? path : `${BASE_URL}${normalizeApiPath(path)}`;
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(fetchOptions.headers as Record<string, string>),
  };

  const token = getToken();
  if (token) {
    (headers as Record<string, string>)["Authorization"] = `Bearer ${token}`;
  }

  const config: RequestInit = {
    ...fetchOptions,
    headers,
  };

  if (body && typeof body === "object" && !(body instanceof FormData)) {
    config.body = JSON.stringify(body);
  } else if (body instanceof FormData) {
    delete (headers as Record<string, string>)["Content-Type"];
    config.body = body;
  }

  const response = await fetch(url, config);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const authInvalid =
      response.status === 401 ||
      (response.status === 403 &&
        data?.message &&
        /invalide|expiré|expired|invalid|token/i.test(String(data.message)));
    if (authInvalid) {
      clearToken();
      window.dispatchEvent(new CustomEvent("auth:logout"));
    }
    throw Object.assign(new Error(data?.message || data?.error || "Erreur API"), {
      status: response.status,
      data,
    });
  }

  return data as ApiResponse<T> & T;
}

export const api = {
  get: <T = unknown>(path: string, options?: RequestInit) =>
    request<T>(path, { ...options, method: "GET" }),

  post: <T = unknown>(path: string, body?: object | FormData, options?: RequestInit) =>
    request<T>(path, { ...options, method: "POST", body: body as object }),

  put: <T = unknown>(path: string, body?: object, options?: RequestInit) =>
    request<T>(path, { ...options, method: "PUT", body }),

  delete: <T = unknown>(path: string, options?: RequestInit) =>
    request<T>(path, { ...options, method: "DELETE" }),
};

export default api;
