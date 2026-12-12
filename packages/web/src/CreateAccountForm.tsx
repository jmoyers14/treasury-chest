import { MIN_PASSWORD_LENGTH, registerInput } from "@treasury-chest/common";
import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import {
  FormError,
  fieldClass,
  submitClass,
  switchLinkClass,
} from "./authForm.tsx";
import { queryClient, reasonOf, trpc } from "./trpc.ts";

interface FieldErrors {
  email?: string;
  password?: string;
}

const EMAIL_TAKEN_REASON = "EmailTakenError";

/** The first message for each field, from the same schema auth.register validates with. */
const fieldErrorsFor = (email: string, password: string): FieldErrors => {
  const parsed = registerInput.safeParse({ email, password });
  if (parsed.success) {
    return {};
  }
  const messageFor = (field: keyof FieldErrors) =>
    parsed.error.issues.find(({ path }) => path[0] === field)?.message;
  return { email: messageFor("email"), password: messageFor("password") };
};

export const CreateAccountForm = ({ onSignIn }: { onSignIn: () => void }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const register = useMutation(
    trpc.auth.register.mutationOptions({
      onSuccess: (user) => {
        queryClient.setQueryData(trpc.auth.me.queryKey(), user);
      },
    }),
  );

  // A taken email is shown under the email field, like the format errors.
  const isEmailTaken =
    register.isError && reasonOf(register.error) === EMAIL_TAKEN_REASON;
  const emailError =
    fieldErrors.email ?? (isEmailTaken ? register.error.message : undefined);
  const passwordError = fieldErrors.password;

  // Editing a field clears its own error and the server's answer.
  const editEmail = (value: string) => {
    setEmail(value);
    setFieldErrors(({ password }) => ({ password }));
    register.reset();
  };
  const editPassword = (value: string) => {
    setPassword(value);
    setFieldErrors(({ email }) => ({ email }));
    register.reset();
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors = fieldErrorsFor(email, password);
    setFieldErrors(errors);
    if (errors.email || errors.password) {
      return;
    }
    register.mutate({ email, password });
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-4 rounded-card border border-line bg-card p-7"
    >
      <div>
        <h1 className="text-lg font-semibold text-heading">Create account</h1>
        <p className="mt-1 text-[13px] text-muted">
          Sign up with your email to place indicative orders.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-[13px] font-medium">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          // Only reached by switching from Sign in, so focus moves with the switch.
          autoFocus
          value={email}
          onChange={(event) => editEmail(event.target.value)}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? "email-error" : undefined}
          className={fieldClass}
        />
        {emailError && <FormError id="email-error">{emailError}</FormError>}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-[13px] font-medium">
          Password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => editPassword(event.target.value)}
          aria-invalid={passwordError ? true : undefined}
          aria-describedby="password-hint"
          className={fieldClass}
        />
        {passwordError ? (
          <FormError id="password-hint">{passwordError}</FormError>
        ) : (
          <p id="password-hint" className="text-[13px] text-muted">
            At least {MIN_PASSWORD_LENGTH} characters.
          </p>
        )}
      </div>
      {register.isError && !isEmailTaken && (
        <FormError>Couldn't create account. Try again.</FormError>
      )}
      <button
        type="submit"
        disabled={register.isPending}
        className={submitClass}
      >
        {register.isPending ? "Creating account…" : "Create account"}
      </button>
      <p className="text-center text-[13px] text-muted">
        Already have an account?{" "}
        <button type="button" onClick={onSignIn} className={switchLinkClass}>
          Sign in
        </button>
      </p>
    </form>
  );
};
