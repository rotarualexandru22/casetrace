import { createHash, randomBytes } from "node:crypto";
import { errors, jwtVerify, SignJWT } from "jose";
import { userRoleSchema, type UserRole } from "@casetrace/shared";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
// Absolute session lifetime: rotation never extends a session beyond 7 days after login.
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const ISSUER = "casetrace-api";
const AUDIENCE = "casetrace-web";

export interface AccessTokenClaims {
  userId: number;
  role: UserRole;
  // The refresh token family, so ending a session also ends its access tokens.
  sessionId: string;
}

// Signs a short-lived HS256 access token carrying the user id, role and session id.
export function signAccessToken(claims: AccessTokenClaims, secret: Uint8Array): Promise<string> {
  return new SignJWT({ role: claims.role, sid: claims.sessionId })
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

// Verifies algorithm, signature, issuer, audience, required claims and expiry; never throws.
export async function verifyAccessToken(token: string, secret: Uint8Array): Promise<VerifyResult> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
      requiredClaims: ["exp", "iat", "sub", "sid"],
      maxTokenAge: `${ACCESS_TOKEN_TTL_SECONDS}s`,
    });
    const userId = Number(payload.sub);
    const role = userRoleSchema.safeParse(payload.role);
    const sessionId = payload.sid;
    if (!Number.isSafeInteger(userId) || !role.success || typeof sessionId !== "string") {
      return { ok: false, reason: "invalid" };
    }
    return { ok: true, claims: { userId, role: role.data, sessionId } };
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
