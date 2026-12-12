import { useQuery } from "@tanstack/react-query";
import {
  formatBps,
  formatCents,
  formatMonthDay,
  formatTimestamp,
  type OrderStatus,
} from "@treasury-chest/common";
import { FormError } from "../authForm.tsx";
import { trpc } from "../trpc.ts";
import type { Order } from "./usePlaceOrder.ts";

const STATUS_CHIPS: Record<OrderStatus, { label: string; className: string }> =
  {
    submitted: {
      label: "Submitted",
      className: "bg-pending-soft text-pending-ink",
    },
    filled: { label: "Filled", className: "bg-filled-soft text-filled-ink" },
    // Gray, not red: cancelling isn't a failure.
    cancelled: { label: "Cancelled", className: "bg-divider text-muted" },
  };

// Amounts and yields right-align so their digits line up; dates, times and
// terms left-align like the text columns they read as.
const numberCell = "px-3 py-2.5 text-right font-mono tabular-nums";
const textFigureCell = "px-3 py-2.5 text-left font-mono tabular-nums";

interface OrderHistoryProps {
  /** The order just placed, tinted so the user sees where it landed. */
  highlightedOrderId: string | null;
}

/** The user's orders, newest first. */
export const OrderHistory = ({ highlightedOrderId }: OrderHistoryProps) => {
  const orders = useQuery(trpc.orders.list.queryOptions());

  return (
    <section className="rounded-card border border-line bg-card px-2 pt-5 pb-2">
      <div className="flex items-baseline justify-between gap-3 px-3 pb-3">
        <h2 className="text-base font-semibold text-heading">Order history</h2>
        <span className="text-xs text-muted">
          Recorded, not executed. Newest first.
        </span>
      </div>

      {orders.isPending && (
        <div className="flex flex-col gap-2.5 px-3 pt-2 pb-3" aria-hidden>
          <div className="h-5 rounded bg-divider" />
          <div className="h-5 rounded bg-divider" />
          <div className="h-5 w-[70%] rounded bg-divider" />
        </div>
      )}

      {orders.isError && (
        <div className="flex items-center gap-3 px-3 pt-1 pb-3">
          <FormError>Couldn't load your orders.</FormError>
          <button
            type="button"
            onClick={() => orders.refetch()}
            disabled={orders.isFetching}
            className="focus-ring cursor-pointer rounded-control text-[13px] font-medium text-link hover:underline disabled:cursor-default disabled:text-muted"
          >
            Retry
          </button>
        </div>
      )}

      {orders.data?.length === 0 && (
        <div className="mx-3 mt-1 mb-3 rounded-card border border-dashed border-field p-7 text-center text-[13px] text-muted">
          No orders yet. Pick a term on the curve and place your first order.
        </div>
      )}

      {orders.data && orders.data.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead>
              <tr className="border-b border-divider text-xs text-muted">
                <th scope="col" className="px-3 py-2.5 text-left font-medium">
                  Submitted
                </th>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">
                  Term
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Amount
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Yield
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Est. interest
                </th>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">
                  Curve date
                </th>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {orders.data.map((order) => (
                <OrderRow
                  key={order.id}
                  order={order}
                  isHighlighted={order.id === highlightedOrderId}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

const OrderRow = ({
  order,
  isHighlighted,
}: {
  order: Order;
  isHighlighted: boolean;
}) => {
  const chip = STATUS_CHIPS[order.status];
  return (
    <tr
      className={`border-b border-divider transition-colors duration-700 last:border-b-0 ${isHighlighted ? "bg-selected" : ""}`}
    >
      <td className={`${textFigureCell} text-muted`}>
        {formatTimestamp(order.createdAt)}
      </td>
      <td className={`${textFigureCell} font-medium text-heading`}>
        {order.term}
      </td>
      <td className={`${numberCell} text-heading`}>
        {formatCents(order.amountCents)}
      </td>
      <td className={`${numberCell} text-heading`}>
        {formatBps(order.yieldBps)}
      </td>
      <td className={numberCell}>
        {formatCents(order.estimatedInterestCents)}
      </td>
      <td className={textFigureCell}>{formatMonthDay(order.asOf)}</td>
      <td className="px-3 py-2.5">
        <span
          className={`inline-block rounded-control px-2 py-0.5 text-xs font-medium ${chip.className}`}
        >
          {chip.label}
        </span>
      </td>
    </tr>
  );
};
