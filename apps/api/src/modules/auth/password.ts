import argon2 from "argon2";

// OWASP minimum for Argon2id (19 MiB, 2 iterations), light enough for a free-tier server.
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export function verifyPassword(hash: string, password: string): Promise<boolean> {
  return argon2.verify(hash, password);
}

let dummyHash: Promise<string> | undefined;

// Spends the same time as a real check when the user does not exist, so timing reveals nothing.
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHash ??= hashPassword("dummy-password-for-timing");
  await argon2.verify(await dummyHash, password);
  return false;
}
