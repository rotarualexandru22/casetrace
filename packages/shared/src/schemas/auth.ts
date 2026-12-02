import { z } from "zod";

export const USER_ROLES = ["analyst", "qa", "admin"] as const;
export const userRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof userRoleSchema>;

export const loginRequestSchema = z.object({
  email: z
    .email()
    .max(254)
    .transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(256),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

// The signed-in user as exposed to the web app; never includes the password hash.
export const sessionUserSchema = z.object({
  id: z.number().int(),
  email: z.email(),
  name: z.string(),
  role: userRoleSchema,
});

export type SessionUser = z.infer<typeof sessionUserSchema>;

export const sessionResponseSchema = z.object({ user: sessionUserSchema });

export type SessionResponse = z.infer<typeof sessionResponseSchema>;
