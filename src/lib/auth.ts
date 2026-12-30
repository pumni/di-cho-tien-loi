import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { and, desc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { householdMembers, users } from "@/db/schema";
import { DEFAULT_DEV_AUTH_SECRET, env } from "@/lib/env";
import { AppError } from "@/lib/errors";

export type UserRole = "owner" | "member" | "admin";

export interface SessionPayload {
  userId: string;
  role: UserRole;
  activeHouseholdId?: string | null;
  exp: number; // unix seconds
}

export interface AuthContext {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  householdId: string | null;
  householdRole: "owner" | "member" | null;
}

export const SESSION_COOKIE_NAME = "dichotienloi_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 ngày

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

function sign(data: string): string {
  if (process.env.NODE_ENV === "production" && env.AUTH_SECRET === DEFAULT_DEV_AUTH_SECRET) {
    throw new Error(
      "AUTH_SECRET phải được cấu hình riêng trước khi bật phiên đăng nhập production."
    );
  }
  return crypto.createHmac("sha256", env.AUTH_SECRET).update(data).digest("base64url");
}

export function createSessionToken(
  userId: string,
  role: UserRole,
  activeHouseholdId?: string | null
): string {
  const payload: SessionPayload = {
    userId,
    role,
    ...(activeHouseholdId ? { activeHouseholdId } : {}),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = sign(encoded);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  if (process.env.NODE_ENV === "production" && env.AUTH_SECRET === DEFAULT_DEV_AUTH_SECRET) {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = sign(encoded);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.userId || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function setSessionCookie(
  userId: string,
  role: UserRole,
  activeHouseholdId?: string | null
): Promise<void> {
  const token = createSessionToken(userId, role, activeHouseholdId);
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
}

export async function getSessionUser(): Promise<AuthContext | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.id, payload.userId))
    .limit(1);

  if (!user?.isActive) return null;

  let membership: { householdId: string; role: string } | undefined;

  if (payload.activeHouseholdId) {
    const [active] = await db
      .select({
        householdId: householdMembers.householdId,
        role: householdMembers.role,
      })
      .from(householdMembers)
      .where(
        and(
          eq(householdMembers.userId, user.id),
          eq(householdMembers.householdId, payload.activeHouseholdId)
        )
      )
      .limit(1);
    membership = active;
  }

  if (!membership) {
    const [latest] = await db
      .select({
        householdId: householdMembers.householdId,
        role: householdMembers.role,
      })
      .from(householdMembers)
      .where(eq(householdMembers.userId, user.id))
      .orderBy(desc(householdMembers.joinedAt))
      .limit(1);
    membership = latest;
  }

  return {
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role as UserRole,
    householdId: membership?.householdId ?? null,
    householdRole: (membership?.role as "owner" | "member") ?? null,
  };
}

export async function requireAuth(): Promise<AuthContext> {
  const user = await getSessionUser();
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "Bạn cần đăng nhập để thực hiện thao tác này.");
  }
  return user;
}

export async function requireHousehold(): Promise<AuthContext & { householdId: string }> {
  const user = await requireAuth();
  if (!user.householdId) {
    throw new AppError(400, "NO_HOUSEHOLD", "Tài khoản của bạn chưa thuộc nhóm gia đình nào.");
  }
  return { ...user, householdId: user.householdId };
}

export async function requireAdmin(): Promise<AuthContext> {
  const user = await requireAuth();
  if (user.role !== "admin") {
    throw new AppError(403, "FORBIDDEN", "Bạn không có quyền quản trị để truy cập tài nguyên này.");
  }
  return user;
}

/** Yêu cầu chủ hộ (hoặc admin hệ thống) — dùng cho cấu hình cấp hộ gia đình. */
export function assertHouseholdOwner(
  auth: AuthContext & { householdId: string },
  message = "Chỉ chủ hộ mới có quyền thực hiện thao tác này."
): void {
  if (auth.householdRole !== "owner" && auth.role !== "admin") {
    throw new AppError(403, "FORBIDDEN", message);
  }
}
