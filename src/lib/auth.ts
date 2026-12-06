import crypto from "crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "toquio_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function getSessionSecret(): string {
  return (
    process.env.TOQUIO_SESSION_SECRET ||
    process.env.PLUGGY_CLIENT_SECRET ||
    "toquio-local-dev-secret-change-in-vercel"
  );
}

export function getExpectedPassword(): string {
  return process.env.TOQUIO_PASSWORD || "toquio123";
}

export function isUsingDefaultPassword(): boolean {
  return !process.env.TOQUIO_PASSWORD;
}

function signPayload(payload: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("hex");
}

export function createSessionToken(): string {
  const issuedAt = Date.now().toString();
  const payload = `toquio_owner:${issuedAt}`;
  const sig = signPayload(payload);
  return Buffer.from(`${payload}:${sig}`).toString("base64url");
}

export function verifySessionToken(token?: string | null): boolean {
  if (!token) return false;
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const parts = decoded.split(":");
    if (parts.length !== 3) return false;
    const [subject, issuedAt, sig] = parts;
    if (subject !== "toquio_owner") return false;
    const expected = signPayload(`${subject}:${issuedAt}`);
    if (sig.length !== expected.length) return false;
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

export async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function setSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, createSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}
