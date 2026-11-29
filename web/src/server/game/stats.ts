/** Class statistics for the teacher app (TASK8). Pure functions, no I/O, no LLM. */

export interface Histogram {
  /** bins[k] = number of scores equal to k, for k = 0..max. */
  bins: number[];
  mean: number;
  median: number;
  /** Population standard deviation. */
  sd: number;
  n: number;
}

export function histogram(scores: number[], max: number): Histogram {
  const bins = Array.from({ length: max + 1 }, () => 0);
  for (const s of scores) if (s >= 0 && s <= max) bins[Math.round(s)]++;
  const n = scores.length;
  if (n === 0) return { bins, mean: 0, median: 0, sd: 0, n };
  const mean = scores.reduce((a, b) => a + b, 0) / n;
  const sorted = scores.slice().sort((a, b) => a - b);
  const median = n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const sd = Math.sqrt(scores.reduce((a, s) => a + (s - mean) ** 2, 0) / n);
  return { bins, mean, median, sd, n };
}
