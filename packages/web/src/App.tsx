import { useQuery } from "@tanstack/react-query";
import { TERMS } from "@treasury-chest/common";
import { trpc } from "./trpc.ts";

export const App = () => (
  <main className="mx-auto max-w-3xl space-y-6 p-8">
    <header className="space-y-1">
      <h1 className="text-3xl font-semibold text-heading">Treasury Chest</h1>
      <SignedInAs />
    </header>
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
);

const SignedInAs = () => {
  const me = useQuery(trpc.auth.me.queryOptions());

  if (me.isPending) {
    return <p className="text-muted">Loading…</p>;
  }
  if (me.isError) {
    return (
      <p className="text-rejected-ink">
        Couldn't reach the API: {me.error.message}
      </p>
    );
  }
  return <p className="text-muted">Signed in as {me.data.email}</p>;
};
