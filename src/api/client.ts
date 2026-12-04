"use client";

import createClient, { type Middleware } from "openapi-fetch";
import type { components, paths } from "./schema";

export type Schemas = components["schemas"];
export type ApiErrorBody = Schemas["Error"];

/** Error dari API. Tampilkan `message` (bahasa Indonesia); pakai `code` untuk logika. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public requestId?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function toApiError(status: number, body: unknown): ApiError {
  const b = (body ?? {}) as Partial<ApiErrorBody>;
  return new ApiError(
    status,
    b.code ?? `http_${status}`,
    b.message ?? `Permintaan gagal (HTTP ${status})`,
    b.request_id,
  );
}

const sessionGuard: Middleware = {
  async onResponse({ response }) {
    if (response.status === 401 && typeof window !== "undefined") {
      const body = await response.clone().json().catch(() => null);
      if (body?.code === "session_expired") {
        const next = window.location.pathname + window.location.search;
        window.location.assign(`/login?next=${encodeURIComponent(next)}`);
      }
    }
    return response;
  },
};

/**
 * Client bertipe dari `api/openapi.yaml`. Semua panggilan lewat proxy Next.js
 * (`/api/backend`), yang menempelkan token dari cookie httpOnly.
 */
export const api = createClient<paths>({ baseUrl: "/api/backend" });
api.use(sessionGuard);

/** Ambil `data` atau lempar ApiError. */
export async function unwrap<T>(
  p: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await p;
  if (!response.ok) throw toApiError(response.status, error);
  return data as T;
}
