import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

export const fieldClass =
  "focus-ring h-10 w-full rounded-control border border-field bg-card px-2.5 text-sm text-heading";

export const submitClass =
  "focus-ring flex h-11 w-full cursor-pointer items-center justify-center rounded-control bg-action font-medium text-white hover:bg-action-hover disabled:cursor-default disabled:opacity-60";

export const switchLinkClass =
  "focus-ring cursor-pointer rounded-control font-medium text-link hover:underline";

/** A red line with an alert icon: under a field, or above the submit button. */
export const FormError = ({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) => (
  <div
    id={id}
    role="alert"
    className="flex items-center gap-2 text-[13px] text-rejected-ink"
  >
    <CircleAlert size={16} aria-hidden />
    {children}
  </div>
);
