/** Every term the Treasury par yield feed publishes, shortest first. */
export const TERMS = [
  "1M",
  "1.5M",
  "2M",
  "3M",
  "4M",
  "6M",
  "1Y",
  "2Y",
  "3Y",
  "5Y",
  "7Y",
  "10Y",
  "20Y",
  "30Y",
] as const;

export type Term = (typeof TERMS)[number];

const MONTHS_PER_YEAR = 12;

const MONTHS_BY_TERM: Record<Term, number> = {
  "1M": 1,
  "1.5M": 1.5,
  "2M": 2,
  "3M": 3,
  "4M": 4,
  "6M": 6,
  "1Y": 12,
  "2Y": 24,
  "3Y": 36,
  "5Y": 60,
  "7Y": 84,
  "10Y": 120,
  "20Y": 240,
  "30Y": 360,
};

/** A term's length in years: `1.5M` is 1.5 / 12. */
export const yearsFor = (term: Term): number =>
  MONTHS_BY_TERM[term] / MONTHS_PER_YEAR;
