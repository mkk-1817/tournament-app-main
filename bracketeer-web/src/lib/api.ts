import { cookies } from "next/headers";

const API_URL =
  process.env.API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:8000/api/v1";
export const TOKEN_COOKIE = "bracketeer_token";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function authHeader(): Promise<Record<string, string>> {
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

type Options = RequestInit & { auth?: boolean };

/** Server-side call to the Bracketeer API. Throws ApiError with the API's own message. */
export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const { auth = true, headers, ...rest } = options;
  const response = await fetch(`${API_URL}${path}`, {
    ...rest,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(auth ? await authHeader() : {}),
      ...(headers as Record<string, string>),
    },
  });

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const detail = payload?.detail;
    const message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((d: { msg?: string }) => d.msg ?? "Invalid value").join(", ")
          : "The API could not complete that request";
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

/** Same call, but a missing or failed response comes back as null instead of throwing. */
export async function apiSafe<T>(path: string, options: Options = {}): Promise<T | null> {
  try {
    return await api<T>(path, options);
  } catch {
    return null;
  }
}
