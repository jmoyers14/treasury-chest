import { describe, expect, it } from "vitest";
import { z } from "zod";
import { registerInput } from "./auth.ts";

describe("registerInput", () => {
  it("accepts a well-formed email and an 8-character password", () => {
    const result = registerInput.safeParse({
      email: "new.user@example.test",
      password: "12345678",
    });

    expect(result.success).toBe(true);
  });

  it("rejects a malformed email and a 7-character password, each on its own field", () => {
    const result = registerInput.safeParse({
      email: "not-an-email",
      password: "1234567",
    });

    if (result.success) {
      throw new Error("expected the input to be rejected");
    }
    const { fieldErrors } = z.flattenError(result.error);
    expect(fieldErrors.email).toEqual(["Enter a valid email address."]);
    expect(fieldErrors.password).toEqual(["Use at least 8 characters."]);
  });
});
