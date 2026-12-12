import { useMutation } from "@tanstack/react-query";
import { CircleAlert, Landmark } from "lucide-react";
import { type FormEvent, useState } from "react";
import { isUnauthorized, queryClient, trpc } from "./trpc.ts";

const DEMO_EMAIL = "demo@modernfi.test";
const DEMO_PASSWORD = "demo1234";

const fieldClass =
  "focus-ring h-10 w-full rounded-control border border-field bg-card px-2.5 text-sm text-heading";

export const SignIn = () => {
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
    <div className="flex min-h-screen items-center justify-center bg-app px-4 py-12 text-sm">
      <div className="flex w-full max-w-[380px] flex-col gap-5">
        <div className="flex items-center justify-center gap-2.5 text-heading">
          <Landmark size={20} className="text-action" aria-hidden />
          <span className="text-lg font-semibold">Treasury Chest</span>
        </div>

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
            className="focus-ring flex h-11 w-full cursor-pointer items-center justify-center rounded-control bg-action font-medium text-white hover:bg-action-hover disabled:cursor-default disabled:opacity-60"
          >
            {login.isPending ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <div className="flex items-center justify-between gap-3 rounded-card bg-divider px-3.5 py-3 text-[13px]">
          <div>
            <div className="font-medium text-body">Demo account</div>
            <div className="mt-0.5 font-mono text-xs text-muted">
              {DEMO_EMAIL} · {DEMO_PASSWORD}
            </div>
          </div>
          <button
            type="button"
            onClick={fillDemo}
            className="focus-ring cursor-pointer rounded-control font-medium text-link hover:underline"
          >
            Use demo
          </button>
        </div>
      </div>
    </div>
  );
};

const SignInError = ({ error }: { error: unknown }) => (
  <div
    role="alert"
    className="flex items-center gap-2 text-[13px] text-rejected-ink"
  >
    <CircleAlert size={16} aria-hidden />
    {isUnauthorized(error)
      ? "Invalid email or password"
      : "Couldn't sign in. Try again."}
  </div>
);
