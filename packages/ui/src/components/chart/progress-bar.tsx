export type ProgressPart = {
  label: string;
  value: number;
  tone: 'current' | 'expected';
};

/** Parts of a total on one bar, with an optional marker for the goal. */
export function ProgressBar({
  label,
  parts,
  goal,
}: {
  /** The numbers in words. Nothing on the bar is read out on its own. */
  label: string;
  parts: ProgressPart[];
  goal?: number | undefined;
}) {
  const total = parts.reduce((sum, { value }) => sum + value, 0);
  const max = Math.max(total, goal ?? 0);
  const share = (value: number) => (max ? (value / max) * 100 : 0);
  return (
    <div className="ui-progress" role="img" aria-label={label}>
      <div className="ui-progress-track">
        {parts.map((part) => (
          <span
            key={part.label}
            data-tone={part.tone}
            style={{ width: `${share(part.value)}%` }}
          />
        ))}
      </div>
      {goal !== undefined && goal > 0 && (
        <span
          className="ui-progress-goal"
          style={{ left: `${share(goal)}%` }}
        />
      )}
    </div>
  );
}
