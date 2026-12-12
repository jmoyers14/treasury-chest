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
