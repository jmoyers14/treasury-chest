import { useMutation } from "@tanstack/react-query";
import type { Term } from "@treasury-chest/common";
import { Landmark } from "lucide-react";
import { useEffect, useState } from "react";
import { CurveCard } from "./curve/CurveCard.tsx";
import { OrderHistory } from "./orders/OrderHistory.tsx";
import { OrderTicket } from "./orders/OrderTicket.tsx";
import { endSession, trpc } from "./trpc.ts";

interface DeskProps {
  email: string;
}

const HIGHLIGHT_MS = 2500;

/** The signed-in screen: the curve and the order ticket side by side, order history below. */
export const Desk = ({ email }: DeskProps) => {
  // Shared so a click on the chart sets the ticket's term, and the ticket's
  // select moves the chart's marker.
  const [selectedTerm, setSelectedTerm] = useState<Term>("3M");
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!placedOrderId) {
      return;
    }
    const timeout = setTimeout(() => setPlacedOrderId(null), HIGHLIGHT_MS);
    return () => clearTimeout(timeout);
  }, [placedOrderId]);

  return (
    <div className="min-h-screen bg-app text-sm">
      <DeskHeader email={email} />
      <main className="mx-auto flex max-w-[1200px] flex-col gap-6 p-6">
        <div className="flex flex-wrap items-stretch gap-6">
          <div className="min-w-0 flex-[999_1_560px]">
            <CurveCard
              selectedTerm={selectedTerm}
              onSelectTerm={setSelectedTerm}
            />
          </div>
          <div className="min-w-0 flex-[1_1_300px]">
            <OrderTicket
              term={selectedTerm}
              onSelectTerm={setSelectedTerm}
              onPlaced={(order) => setPlacedOrderId(order.id)}
            />
          </div>
        </div>
        <OrderHistory highlightedOrderId={placedOrderId} />
      </main>
    </div>
  );
};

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
