// Each demo's design size. The page reserves this box before a demo's code
// loads, so nothing below it moves when the demo arrives.
export type DemoSize = { width: number; height: number };

// A second design for a phone column, used when the demo's box is narrower than `below`.
export type CompactSize = DemoSize & { below: number };

const PHONE_COLUMN = 358;
const SWITCH_BELOW = 560;

export const DEMO_SIZES = {
  map: { width: 920, height: 480 },
  mapCompact: { below: SWITCH_BELOW, width: PHONE_COLUMN, height: 676 },
  pipeline: { width: 960, height: 242 },
  pipelineCompact: { below: SWITCH_BELOW, width: PHONE_COLUMN, height: 494 },
  goal: { width: 320, height: 304 },
  network: { width: 960, height: 580 },
  networkCompact: { below: SWITCH_BELOW, width: PHONE_COLUMN, height: 626 },
} satisfies Record<string, DemoSize | CompactSize>;
