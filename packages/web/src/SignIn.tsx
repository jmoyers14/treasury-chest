import { useMutation } from "@tanstack/react-query";
import { Landmark } from "lucide-react";
import { type FormEvent, useState } from "react";
import {
  FormError,
  fieldClass,
  submitClass,
  switchLinkClass,
} from "./authForm.tsx";
import { CreateAccountForm } from "./CreateAccountForm.tsx";
import { isUnauthorized, queryClient, trpc } from "./trpc.ts";

const DEMO_EMAIL = "demo@modernfi.test";
const DEMO_PASSWORD = "chest-ledger-4417";

type Mode = "signIn" | "createAccount";

/** The signed-out screen: one card that switches between Sign in and Create account. */
export const SignIn = () => {
  const [mode, setMode] = useState<Mode>("signIn");
  const [hasSwitched, setHasSwitched] = useState(false);
  const switchTo = (next: Mode) => {
    setMode(next);
    setHasSwitched(true);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-app px-4 py-12 text-sm">
      <div className="flex w-full max-w-[380px] flex-col gap-5">
        <div className="flex items-center justify-center gap-2.5 text-heading">
          <Landmark size={20} className="text-action" aria-hidden />
          <span className="text-lg font-semibold">Treasury Chest</span>
        </div>
        {mode === "signIn" ? (
          <SignInForm
            isEmailFocused={hasSwitched}
            onCreateAccount={() => switchTo("createAccount")}
          />
        ) : (
          <CreateAccountForm onSignIn={() => switchTo("signIn")} />
        )}
      </div>
    </div>
  );
};

const SignInForm = ({
  isEmailFocused,
  onCreateAccount,
}: {
  // Focus follows a switch back from Create account, but not the first load.
  isEmailFocused: boolean;
  onCreateAccount: () => void;
}) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = useMutation(
    trpc.auth.login.mutationOptions({
      onSuccess: (user) => {
        queryClient.setQueryData(trpc.auth.me.queryKey(), user);
      },
    }),
  );

  // Editing either field clears the error line (docs/ux.md § Sign in).
  const editEmail = (value: string) => {
    setEmail(value);
    login.reset();
  };
  const editPassword = (value: string) => {
    setPassword(value);
    login.reset();
  };
  const fillDemo = () => {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    login.reset();
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    login.mutate({ email, password });
  };

  return (
    <>
      <form
        noValidate
        onSubmit={submit}
        className="flex flex-col gap-4 rounded-card border border-line bg-card p-7"
      >
        <div>
          <h1 className="text-lg font-semibold text-heading">Sign in</h1>
          <p className="mt-1 text-[13px] text-muted">
            Liquidity desk: indicative Treasury yields and orders.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-[13px] font-medium">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            autoFocus={isEmailFocused}
            value={email}
            onChange={(event) => editEmail(event.target.value)}
            className={fieldClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="text-[13px] font-medium">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => editPassword(event.target.value)}
            className={fieldClass}
          />
        </div>
        {login.isError && <SignInError error={login.error} />}
        <button
          type="submit"
          disabled={login.isPending}
          className={submitClass}
        >
          {login.isPending ? "Signing in…" : "Sign in"}
        </button>
        <p className="text-center text-[13px]">
          <button
            type="button"
            onClick={onCreateAccount}
            className={switchLinkClass}
          >
            Create an account
          </button>
        </p>
      </form>

      <div className="flex items-center justify-between gap-3 rounded-card bg-divider px-3.5 py-3 text-[13px]">
        <div>
          <div className="font-medium text-body">Demo account</div>
          <div className="mt-0.5 font-mono text-xs text-muted">
            {DEMO_EMAIL} · {DEMO_PASSWORD}
          </div>
        </div>
        <button type="button" onClick={fillDemo} className={switchLinkClass}>
          Use demo
        </button>
      </div>
    </>
  );
};

const SignInError = ({ error }: { error: unknown }) => (
  <FormError>
    {isUnauthorized(error)
      ? "Invalid email or password"
      : "Couldn't sign in. Try again."}
  </FormError>
);
