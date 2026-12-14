import { API_BASE_URL } from "@/config/api";
import { ApiError } from "./errors";
import type { ApiErrorResponse } from "@/types/api";

const DEFAULT_TIMEOUT_MS = 30_000;

export async function apiClient<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  const url = `${API_BASE_URL}${path}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });

    if (!response.ok) {
      let errorBody: ApiErrorResponse | undefined;
      try {
        errorBody = (await response.json()) as ApiErrorResponse;
      } catch {
        // response body is not JSON — ignore
      }

      throw new ApiError(
        response.status,
        errorBody?.error?.message ?? response.statusText,
        errorBody?.error?.details,
        errorBody?.request_id,
      );
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;

    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(0, "Request timed out");
    }

    throw new ApiError(0, (error as Error).message ?? "Network error");
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function apiGet<T>(
  path: string,
  params?: Record<string, string>,
): Promise<T> {
  const query = params ? `?${new URLSearchParams(params).toString()}` : "";
  return apiClient<T>(`${path}${query}`, { method: "GET" });
}

export async function apiPost<T>(
  path: string,
  body?: unknown,
): Promise<T> {
  return apiClient<T>(path, {
    method: "POST",
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}
