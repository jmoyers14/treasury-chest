import { useQuery } from "@tanstack/react-query";
import { Desk } from "./Desk.tsx";
import { SignIn } from "./SignIn.tsx";
import { isUnauthorized, trpc } from "./trpc.ts";

/** No router: `auth.me` alone picks Sign in or the Desk (docs/ux.md § Auth states). */
export const App = () => {
  const me = useQuery(trpc.auth.me.queryOptions());

  // Blank, not a spinner, so a signed-in reload never flashes Sign in.
  if (me.isPending) {
    return <div className="min-h-screen bg-app" />;
  }
  // A network blip on a background refetch keeps the Desk; only a confirmed
  // UNAUTHORIZED, or never having had a user, shows Sign in.
  if (!me.data || (me.isError && isUnauthorized(me.error))) {
    return <SignIn />;
  }
  return <Desk email={me.data.email} />;
};
