import { createHash, randomBytes } from "node:crypto";
import { errors, jwtVerify, SignJWT } from "jose";
import { userRoleSchema, type UserRole } from "@casetrace/shared";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

const ISSUER = "casetrace-api";
const AUDIENCE = "casetrace-web";

export interface AccessTokenClaims {
  userId: number;
  role: UserRole;
}

// Signs a short-lived HS256 access token carrying the user id and role.
export function signAccessToken(claims: AccessTokenClaims, secret: Uint8Array): Promise<string> {
  return new SignJWT({ role: claims.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(claims.userId))
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(secret);
}

export type VerifyResult =
  { ok: true; claims: AccessTokenClaims } | { ok: false; reason: "expired" | "invalid" };

// Verifies signature, issuer, audience and expiry; never throws for bad tokens.
export async function verifyAccessToken(token: string, secret: Uint8Array): Promise<VerifyResult> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
    });
    const userId = Number(payload.sub);
    const role = userRoleSchema.safeParse(payload.role);
    if (!Number.isSafeInteger(userId) || !role.success) return { ok: false, reason: "invalid" };
    return { ok: true, claims: { userId, role: role.data } };
  } catch (error) {
    if (error instanceof errors.JWTExpired) return { ok: false, reason: "expired" };
    return { ok: false, reason: "invalid" };
  }
}

// A random opaque refresh token; only its hash is stored.
export function generateRefreshToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
