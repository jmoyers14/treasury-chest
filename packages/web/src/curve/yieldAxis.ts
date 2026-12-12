// Padding keeps the highest and lowest dots off the plot's edges; 25 bps is
// the gridline step, so the domain always starts and ends on a gridline.
const PADDING_BPS = 8;
const GRID_STEP_BPS = 25;

export interface YieldAxis {
  domainBps: [low: number, high: number];
  ticksBps: number[];
}

/** The y-axis for a chart showing `yieldsBps` (every yield on screen, at least one). */
export const yieldAxisFor = (yieldsBps: number[]): YieldAxis => {
  const low =
    Math.floor((Math.min(...yieldsBps) - PADDING_BPS) / GRID_STEP_BPS) *
    GRID_STEP_BPS;
  const high =
    Math.ceil((Math.max(...yieldsBps) + PADDING_BPS) / GRID_STEP_BPS) *
    GRID_STEP_BPS;
  const ticksBps: number[] = [];
  for (let tick = low; tick <= high; tick += GRID_STEP_BPS) {
    ticksBps.push(tick);
  }
  return { domainBps: [low, high], ticksBps };
};
