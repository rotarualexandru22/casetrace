import { randomUUID } from "node:crypto";
import type { LoginRequest, SessionUser } from "@casetrace/shared";
import type { DbOrTx } from "../../db/client.js";
import type { AppContext } from "../../types/app-context.js";
import { HttpError } from "../../utils/http-error.js";
import { recordAudit } from "../audit/audit-service.js";
import { findActiveSessionUser, findUserByEmail, recordLogin } from "../users/user-repository.js";
import {
  findRefreshToken,
  findRefreshTokenForUpdate,
  insertRefreshToken,
  markTokenReplaced,
  revokeFamily,
} from "./auth-repository.js";
import { verifyAgainstDummy, verifyPassword } from "./password.js";
import {
  generateRefreshToken,
  hashRefreshToken,
  REFRESH_TOKEN_TTL_SECONDS,
  signAccessToken,
} from "./tokens.js";

export interface AuthResult {
  user: SessionUser;
  accessToken: string;
  refreshToken: string;
  refreshTokenId: number;
}

const invalidCredentials = () =>
  HttpError.unauthorized("Invalid email or password.", "invalid_credentials");
const invalidRefresh = () =>
  HttpError.unauthorized("Your session has ended. Please sign in again.", "invalid_refresh_token");

// Creates a new access token and a refresh token in the given family.
async function issueTokens(
  ctx: AppContext,
  db: DbOrTx,
  user: SessionUser,
  familyId: string,
): Promise<AuthResult> {
  const refreshToken = generateRefreshToken();
  const refreshTokenId = await insertRefreshToken(db, {
    userId: user.id,
    tokenHash: hashRefreshToken(refreshToken),
    familyId,
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
  });
  const accessToken = await signAccessToken(
    { userId: user.id, role: user.role },
    ctx.config.jwtAccessSecret,
  );
  return { user, accessToken, refreshToken, refreshTokenId };
}

// Checks credentials and starts a new session; failures are audited without revealing the cause.
export async function login(ctx: AppContext, input: LoginRequest): Promise<AuthResult> {
  const user = await findUserByEmail(ctx.db, input.email);
  const valid = user?.isActive
    ? await verifyPassword(user.passwordHash, input.password)
    : await verifyAgainstDummy(input.password);

  if (!user || !valid) {
    await recordAudit(ctx.db, {
      actorId: null,
      action: "auth.login_failed",
      entityType: "user",
      entityId: user?.id ?? null,
      after: { email: input.email },
    });
    throw invalidCredentials();
  }

  const sessionUser: SessionUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  return ctx.db.transaction(async (tx) => {
    await recordLogin(tx, user.id);
    const result = await issueTokens(ctx, tx, sessionUser, randomUUID());
    await recordAudit(tx, {
      actorId: user.id,
      action: "auth.login",
      entityType: "user",
      entityId: user.id,
    });
    return result;
  });
}

type RefreshOutcome = { ok: true; result: AuthResult } | { ok: false };

// Rotates the refresh token. Reusing an already-rotated token revokes the whole family,
// because it means a copy of the token is in someone else's hands.
export async function refreshSession(
  ctx: AppContext,
  rawToken: string | undefined,
): Promise<AuthResult> {
  if (!rawToken) throw invalidRefresh();

  // Revocations must commit even when the request fails, so the transaction returns an outcome.
  const outcome = await ctx.db.transaction(async (tx): Promise<RefreshOutcome> => {
    const token = await findRefreshTokenForUpdate(tx, hashRefreshToken(rawToken));
    if (!token || token.expiresAt <= new Date()) return { ok: false };

    if (token.revokedAt) {
      await revokeFamily(tx, token.familyId);
      await recordAudit(tx, {
        actorId: token.userId,
        action: "auth.refresh_reuse_detected",
        entityType: "user",
        entityId: token.userId,
        after: { familyId: token.familyId },
      });
      return { ok: false };
    }

    const user = await findActiveSessionUser(tx, token.userId);
    if (!user) {
      await revokeFamily(tx, token.familyId);
      return { ok: false };
    }

    const result = await issueTokens(ctx, tx, user, token.familyId);
    await markTokenReplaced(tx, token.id, result.refreshTokenId);
    return { ok: true, result };
  });

  if (!outcome.ok) throw invalidRefresh();
  return outcome.result;
}

// Ends the session the refresh token belongs to; safe to call with a missing or unknown token.
export async function logout(ctx: AppContext, rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const token = await findRefreshToken(ctx.db, hashRefreshToken(rawToken));
  if (!token) return;
  await ctx.db.transaction(async (tx) => {
    await revokeFamily(tx, token.familyId);
    await recordAudit(tx, {
      actorId: token.userId,
      action: "auth.logout",
      entityType: "user",
      entityId: token.userId,
    });
  });
}
