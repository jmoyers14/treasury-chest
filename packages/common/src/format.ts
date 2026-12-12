const BPS_PER_PERCENT = 100;

/** A yield in basis points as a percent to two decimals: 437 → "4.37%". */
export const formatBps = (yieldBps: number): string => {
  const whole = Math.trunc(yieldBps / BPS_PER_PERCENT);
  const hundredths = String(yieldBps % BPS_PER_PERCENT).padStart(2, "0");
  return `${whole}.${hundredths}%`;
};

const MARKET_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  // A YYYY-MM-DD string parses as UTC midnight; formatting in UTC keeps the
  // same calendar day wherever the browser is.
  timeZone: "UTC",
});

/** A YYYY-MM-DD market date as "Dec 11, 2026". */
export const formatMarketDate = (date: string): string =>
  MARKET_DATE_FORMAT.format(new Date(date));

const WHOLE_DOLLARS_FORMAT = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/** Cents as whole US dollars with separators: 500000000 → "$5,000,000". */
export const formatCents = (cents: number): string =>
  WHOLE_DOLLARS_FORMAT.format(Math.round(cents / 100));

const DIGIT_GROUPS = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

/**
 * The amount field's text as the user types: digits only, with separators
 * ("5000000" → "5,000,000"). Leading zeros drop; no digits gives "".
 */
export const formatDollarText = (text: string): string => {
  const digits = text.replace(/\D/g, "");
  return digits ? DIGIT_GROUPS.format(BigInt(digits)) : "";
};

const MONTH_DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** A YYYY-MM-DD market date as "Dec 11". */
export const formatMonthDay = (date: string): string =>
  MONTH_DAY_FORMAT.format(new Date(date));

/**
 * A UTC ISO timestamp as "Dec 12, 9:14 AM" in `timeZone`, which defaults to
 * the runtime's own (the user's, in a browser).
 */
export const formatTimestamp = (iso: string, timeZone?: string): string =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  })
    .format(new Date(iso))
    // Newer ICU puts a narrow no-break space before AM/PM.
    .replace(" ", " ");
