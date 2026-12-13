/** Round steps from zero to at least the largest value, about four of them. */
export function ticks(max: number, count = 4) {
  if (!(max > 0)) return [0, 1];
  const rough = max / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step =
    ([1, 2, 2.5, 5, 10].find((size) => size * power >= rough) ?? 10) * power;
  const last = Math.ceil(max / step - 1e-9);
  return Array.from({ length: last + 1 }, (_, index) => index * step);
}

/** The points to label so that no two labels touch. The last is kept. */
export function labelled(count: number, width: number, space: number) {
  const step = Math.max(1, Math.ceil((count * space) / Math.max(width, 1)));
  return Array.from({ length: count }, (_, index) => index).filter(
    (index) => (count - 1 - index) % step === 0,
  );
}
