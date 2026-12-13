/** A small column chart without axes. Decorative: show the total beside it. */
export function Sparkline({
  values,
  width = 72,
  height = 20,
}: {
  values: number[];
  width?: number;
  height?: number;
}) {
  const top = Math.max(...values, 0);
  const band = width / Math.max(values.length, 1);
  return (
    <svg
      className="ui-sparkline"
      width={width}
      height={height}
      aria-hidden="true"
    >
      {values.map((value, index) => {
        const tall = top ? Math.max((value / top) * height, value ? 2 : 1) : 1;
        return (
          <rect
            key={index}
            data-empty={!value}
            x={index * band + 0.75}
            y={height - tall}
            width={Math.max(band - 1.5, 1)}
            height={tall}
            rx={Math.min(1.5, tall / 2)}
          />
        );
      })}
    </svg>
  );
}
