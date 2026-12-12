import { useMutation } from "@tanstack/react-query";
import { TERMS } from "@treasury-chest/common";
import { Landmark } from "lucide-react";
import { endSession, trpc } from "./trpc.ts";

interface DeskProps {
  email: string;
}

/** The signed-in screen. The curve, order ticket and history arrive in later chunks. */
export const Desk = ({ email }: DeskProps) => (
  <div className="min-h-screen bg-app text-sm">
    <DeskHeader email={email} />
    <main className="mx-auto flex max-w-[1200px] flex-col gap-6 p-6">
      <section className="space-y-2">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted">
          Terms
        </h2>
        <ul className="flex flex-wrap gap-2">
          {TERMS.map((term) => (
            <li
              key={term}
              className="rounded-control border border-line bg-card px-2 py-1 font-mono text-sm tabular-nums text-heading"
            >
              {term}
            </li>
          ))}
        </ul>
      </section>
    </main>
  </div>
);

const DeskHeader = ({ email }: DeskProps) => {
  // Sign in either way: if logout couldn't reach the server, the refetch of
  // auth.me in endSession decides what the user sees.
  const logout = useMutation(
    trpc.auth.logout.mutationOptions({ onSettled: endSession }),
  );

  return (
    <header className="border-b border-line bg-card">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-2.5 text-heading">
          <Landmark size={20} className="text-action" aria-hidden />
          <span className="text-base font-semibold">Treasury Chest</span>
          <span className="border-l border-line pl-2.5 text-[13px] text-muted">
            Liquidity desk
          </span>
        </div>
        <div className="flex items-center gap-4 text-[13px]">
          <span className="text-muted">{email}</span>
          <button
            type="button"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
            className="focus-ring cursor-pointer rounded-control font-medium text-link hover:underline"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
};
