import { describe, expect, it } from "vitest";
import { yieldAxisFor } from "./yieldAxis.ts";

describe("yieldAxisFor", () => {
  it("pads the lowest and highest yields by 8 bps and rounds out to 25 bps", () => {
    const axis = yieldAxisFor([392, 437, 410]);

    expect(axis.domainBps).toEqual([375, 450]);
  });

  it("rounds a padded bound that falls between gridlines out to the next one", () => {
    const axis = yieldAxisFor([380, 445]);

    expect(axis.domainBps).toEqual([350, 475]);
  });

  it("keeps a padded bound that lands exactly on a gridline", () => {
    const axis = yieldAxisFor([408, 417]);

    expect(axis.domainBps).toEqual([400, 425]);
  });

  it("gives a single yield a range around it", () => {
    const axis = yieldAxisFor([400]);

    expect(axis.domainBps).toEqual([375, 425]);
  });

  it("ticks every 25 bps from the bottom of the domain to the top", () => {
    const axis = yieldAxisFor([392, 437]);

    expect(axis.ticksBps).toEqual([375, 400, 425, 450]);
  });
});
