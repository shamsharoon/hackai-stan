// One measured thing: the middle value, the fastest and slowest run, and how
// many runs it is from.
export type Summary = {
  unit: "ms" | "bytes" | "count";
  runs: number;
  median: number;
  min: number;
  max: number;
};

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

export function summarize(
  values: number[],
  unit: Summary["unit"] = "ms",
): Summary {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  const lower = sorted[middle - 1] ?? upper;
  const median = sorted.length % 2 === 0 ? (lower + upper) / 2 : upper;

  return {
    unit,
    runs: sorted.length,
    median: round(median),
    min: round(sorted[0] ?? 0),
    max: round(sorted[sorted.length - 1] ?? 0),
  };
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
