import type { ReactNode } from 'react';

export type BarListItem = {
  key: string;
  label: string;
  /** Length from 0 to 1. */
  share: number;
  /** A darker part of the bar from 0 to 1, such as weighted value. */
  part?: number;
  value: string;
  detail?: ReactNode;
};

/** Ranked or ordered bars that share one scale. Each row can open records. */
export function BarList({
  label,
  items,
  onSelect,
}: {
  label: string;
  items: BarListItem[];
  onSelect?: (key: string) => void;
}) {
  return (
    <ul className="ui-bar-list" aria-label={label}>
      {items.map((item) => {
        const row = (
          <>
            <span className="ui-bar-label">{item.label}</span>
            <span className="ui-bar-value">{item.value}</span>
            <span className="ui-bar-track" aria-hidden="true">
              <span
                data-split={item.part !== undefined}
                style={{ width: `${item.share * 100}%` }}
              />
              {item.part !== undefined && (
                <span data-part style={{ width: `${item.part * 100}%` }} />
              )}
            </span>
            {item.detail && <small>{item.detail}</small>}
          </>
        );
        return (
          <li key={item.key}>
            {onSelect ? (
              <button type="button" onClick={() => onSelect(item.key)}>
                {row}
              </button>
            ) : (
              <div>{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
