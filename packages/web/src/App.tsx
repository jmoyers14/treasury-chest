import { useQuery } from "@tanstack/react-query";
import type { Term } from "@treasury-chest/common";
import { useState } from "react";
import { CurveCard } from "./curve/CurveCard.tsx";
import { trpc } from "./trpc.ts";

export const App = () => {
  const [selectedTerm, setSelectedTerm] = useState<Term>("3M");

  return (
    <main className="mx-auto max-w-[1200px] space-y-6 p-6">
      <header className="space-y-1">
        <p className="text-xl font-semibold text-heading">Treasury Chest</p>
        <SignedInAs />
      </header>
      <CurveCard selectedTerm={selectedTerm} onSelectTerm={setSelectedTerm} />
    </main>
  );
};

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
