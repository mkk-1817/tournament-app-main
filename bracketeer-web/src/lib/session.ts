import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { apiSafe, TOKEN_COOKIE } from "@/lib/api";
import type { User } from "@/lib/types";

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(TOKEN_COOKIE)?.value;
  if (!token) return null;
  return apiSafe<User>("/auth/me");
}

export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

export async function setToken(token: string): Promise<void> {
  const secure =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === "true"
      : process.env.NODE_ENV === "production" &&
        !(process.env.NEXT_PUBLIC_API_URL ?? "").startsWith("http://localhost") &&
        !(process.env.NEXT_PUBLIC_API_URL ?? "").startsWith("http://127.0.0.1");

  (await cookies()).set(TOKEN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearToken(): Promise<void> {
  (await cookies()).delete(TOKEN_COOKIE);
}
