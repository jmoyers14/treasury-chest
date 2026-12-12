import { useQuery } from "@tanstack/react-query";
import { TERMS } from "@treasury-chest/common";
import { trpc } from "./trpc.ts";

export const App = () => (
  <main className="mx-auto max-w-3xl space-y-6 p-8 text-slate-900">
    <header className="space-y-1">
      <h1 className="text-3xl font-semibold">Treasury Chest</h1>
      <SignedInAs />
    </header>
    <section className="space-y-2">
      <h2 className="text-sm font-medium uppercase tracking-wide text-slate-500">
        Terms
      </h2>
      <ul className="flex flex-wrap gap-2">
        {TERMS.map((term) => (
          <li
            key={term}
            className="rounded border border-slate-300 px-2 py-1 text-sm"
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
    return <p className="text-slate-500">Loading…</p>;
  }
  if (me.isError) {
    return (
      <p className="text-red-700">Couldn't reach the API: {me.error.message}</p>
    );
  }
  return <p className="text-slate-600">Signed in as {me.data.email}</p>;
};
