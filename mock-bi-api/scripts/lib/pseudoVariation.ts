// Deterministic "randomness" with no PRNG/faker dependency — same
// hand-rolled-math philosophy as generate-bureaus.ts's index-based naming,
// just for numeric variation instead of naming. Classic sine-hash trick:
// large irrational-ish multipliers make the fractional part of sin(...)
// look uniformly distributed across [0, 1) for integer inputs, while
// staying a pure, seed-reproducible function of (a, b).
export function pseudoVariation(a: number, b: number): number {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
}
