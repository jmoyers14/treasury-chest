import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 8;

/**
 * `auth.register`'s input. The Create account form validates with the same
 * schema, so its inline errors are the API's rules and messages.
 */
export const registerInput = z.object({
  email: z.email("Enter a valid email address."),
  password: z
    .string()
    .min(
      MIN_PASSWORD_LENGTH,
      `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
    ),
});

export type RegisterInput = z.infer<typeof registerInput>;
