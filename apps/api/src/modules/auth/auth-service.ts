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
  SESSION_TTL_SECONDS,
  signAccessToken,
} from "./tokens.js";

// A token rotated this recently is treated as a parallel request (two tabs), not as theft.
const PARALLEL_REFRESH_GRACE_MS = 10_000;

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
const refreshInProgress = () =>
  new HttpError(409, "refresh_in_progress", "The session was just refreshed. Retry the request.");

// Creates a new access token and a refresh token in the given family.
async function issueTokens(
  ctx: AppContext,
  db: DbOrTx,
  user: SessionUser,
  session: { familyId: string; expiresAt: Date },
): Promise<AuthResult> {
  const refreshToken = generateRefreshToken();
  const refreshTokenId = await insertRefreshToken(db, {
    userId: user.id,
    tokenHash: hashRefreshToken(refreshToken),
    familyId: session.familyId,
    expiresAt: session.expiresAt,
  });
  const accessToken = await signAccessToken(
    { userId: user.id, role: user.role, sessionId: session.familyId },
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
    // Only known accounts are named, so attacker-typed emails never fill the append-only log.
    await recordAudit(ctx.db, {
      actorId: null,
      action: "auth.login_failed",
      entityType: "user",
      entityId: user?.id ?? null,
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
    const result = await issueTokens(ctx, tx, sessionUser, {
      familyId: randomUUID(),
      expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000),
    });
    await recordAudit(tx, {
      actorId: user.id,
      action: "auth.login",
      entityType: "user",
      entityId: user.id,
    });
    return result;
  });
}

type RefreshOutcome =
  { kind: "ok"; result: AuthResult } | { kind: "invalid" } | { kind: "in_progress" };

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
    if (!token || token.expiresAt <= new Date()) return { kind: "invalid" };

    if (token.revokedAt) {
      const justRotated =
        token.replacedById !== null &&
        Date.now() - token.revokedAt.getTime() < PARALLEL_REFRESH_GRACE_MS;
      if (justRotated) return { kind: "in_progress" };

      await revokeFamily(tx, token.familyId);
      await recordAudit(tx, {
        actorId: token.userId,
        action: "auth.refresh_reuse_detected",
        entityType: "user",
        entityId: token.userId,
        after: { sessionId: token.familyId },
      });
      return { kind: "invalid" };
    }

    const user = await findActiveSessionUser(tx, token.userId);
    if (!user) {
      await revokeFamily(tx, token.familyId);
      await recordAudit(tx, {
        actorId: null,
        action: "auth.session_revoked",
        entityType: "user",
        entityId: token.userId,
        after: { sessionId: token.familyId, reason: "user_inactive" },
      });
      return { kind: "invalid" };
    }

    // The new token inherits the family's expiry, so rotation never extends the session.
    const result = await issueTokens(ctx, tx, user, {
      familyId: token.familyId,
      expiresAt: token.expiresAt,
    });
    await markTokenReplaced(tx, token.id, result.refreshTokenId);
    return { kind: "ok", result };
  });

  if (outcome.kind === "in_progress") throw refreshInProgress();
  if (outcome.kind === "invalid") throw invalidRefresh();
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
