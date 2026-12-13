import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { Button, Switch } from '@crm/ui';

export type ReorderItem<Id extends string> = {
  id: Id;
  title: string;
  description?: string;
};

/**
 * Turns items on and off and sets their order. Rows can be dragged, and the
 * arrow buttons do the same by keyboard and touch.
 */
export function ReorderList<Id extends string>({
  label,
  items,
  selected,
  max = items.length,
  onChange,
  extra,
}: {
  label: string;
  items: ReorderItem<Id>[];
  /** The items that are on, in order. */
  selected: Id[];
  max?: number;
  onChange: (selected: Id[]) => void;
  extra?: (id: Id) => ReactNode;
}) {
  const list = useRef<HTMLUListElement>(null);
  const focus = useRef<{ id: Id; by: 1 | -1 }>(undefined);
  const [dragging, setDragging] = useState<Id>();
  const [message, setMessage] = useState('');
  const byId = new Map(items.map((item) => [item.id, item]));
  const on = selected.flatMap((id) => byId.get(id) ?? []);
  const off = items.filter(({ id }) => !selected.includes(id));

  useEffect(() => {
    // Moving a row drops focus from its button, so put it back.
    const target = focus.current;
    if (!target) return;
    focus.current = undefined;
    const buttons = list.current?.querySelectorAll<HTMLButtonElement>(
      `[data-item="${target.id}"] [data-move]:not(:disabled)`,
    );
    const same = [...(buttons ?? [])].find(
      ({ dataset }) => dataset.move === String(target.by),
    );
    (same ?? buttons?.[0])?.focus();
  }, [selected]);

  const place = (id: Id, index: number) => {
    const next = selected.filter((item) => item !== id);
    next.splice(index, 0, id);
    onChange(next);
    setMessage(
      `${byId.get(id)?.title} is now ${index + 1} of ${selected.length}.`,
    );
  };
  return (
    <>
      <ul ref={list} className="dash-reorder" aria-label={label}>
        {[...on, ...off].map(({ id, title, description }) => {
          const index = selected.indexOf(id);
          const shown = index !== -1;
          const move = (by: 1 | -1) => {
            focus.current = { id, by };
            place(id, index + by);
          };
          return (
            <li
              key={id}
              data-item={id}
              data-on={shown}
              data-dragging={dragging === id}
              draggable={shown}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move';
                setDragging(id);
              }}
              onDragOver={(event) => {
                if (!dragging || !shown) return;
                event.preventDefault();
                // Swap past the middle only, or rows of unequal height flicker.
                const { top, height } =
                  event.currentTarget.getBoundingClientRect();
                const below = event.clientY > top + height / 2;
                const from = selected.indexOf(dragging);
                if (from < index ? below : from > index && !below)
                  place(dragging, index);
              }}
              onDrop={(event) => event.preventDefault()}
              onDragEnd={() => setDragging(undefined)}
            >
              <GripVertical size={16} aria-hidden="true" />
              <Switch
                checked={shown}
                disabled={!shown && selected.length >= max}
                aria-label={`Show ${title}`}
                onCheckedChange={(checked) =>
                  onChange(
                    checked
                      ? [...selected, id]
                      : selected.filter((item) => item !== id),
                  )
                }
              />
              <div>
                <strong>{title}</strong>
                {description && <small>{description}</small>}
              </div>
              {shown && (
                <div className="dash-reorder-actions">
                  {extra?.(id)}
                  <Button
                    variant="ghost"
                    size="icon"
                    data-move="-1"
                    aria-label={`Move ${title} up`}
                    disabled={index === 0}
                    onClick={() => move(-1)}
                  >
                    <ArrowUp size={16} aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    data-move="1"
                    aria-label={`Move ${title} down`}
                    disabled={index === selected.length - 1}
                    onClick={() => move(1)}
                  >
                    <ArrowDown size={16} aria-hidden="true" />
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="sr-only" role="status">
        {message}
      </p>
    </>
  );
}
