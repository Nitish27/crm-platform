import { lazy, Suspense, useRef, useState, type ComponentProps } from 'react';
import { CalendarDays } from 'lucide-react';
import { useFieldControl } from '../lib/field-control';
import { cn } from '../lib/utils';
import { Button } from './button';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

const Calendar = lazy(() => import('./calendar'));

function parseDay(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : undefined;
}

function formatDay(day: Date) {
  return [
    String(day.getFullYear()).padStart(4, '0'),
    String(day.getMonth() + 1).padStart(2, '0'),
    String(day.getDate()).padStart(2, '0'),
  ].join('-');
}

/** Sets the value the way typing does, so React and form libraries see it. */
function enterValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )?.set?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * A typed date with a calendar. Values are plain calendar dates
 * (YYYY-MM-DD, or YYYY-MM-DDTHH:mm with `time`) and never shift time zone.
 */
export function DatePicker({
  className,
  time = false,
  disabled,
  ref,
  ...props
}: Omit<ComponentProps<'input'>, 'type'> & { time?: boolean }) {
  const input = useRef<HTMLInputElement | null>(null);
  const [selected, setSelected] = useState<Date>();
  const [open, setOpen] = useState(false);
  const control = useFieldControl(props);
  const min = typeof props.min === 'string' ? parseDay(props.min) : undefined;
  const max = typeof props.max === 'string' ? parseDay(props.max) : undefined;
  const today = formatDay(new Date());
  const todayAllowed =
    (!min || formatDay(min) <= today) && (!max || formatDay(max) >= today);
  const choose = (value: string) => {
    if (input.current) enterValue(input.current, value);
    setOpen(false);
  };
  const pick = (day: Date) => {
    const clock = input.current?.value.slice(11) || '09:00';
    choose(time ? `${formatDay(day)}T${clock}` : formatDay(day));
  };
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setSelected(parseDay(input.current?.value ?? ''));
        setOpen(next);
      }}
    >
      <span className={cn('ui-date', className)}>
        <input
          {...control}
          data-slot="date"
          type={time ? 'datetime-local' : 'date'}
          className="ui-input"
          disabled={disabled}
          ref={(node) => {
            input.current = node;
            if (typeof ref === 'function') ref(node);
            else if (ref) ref.current = node;
          }}
        />
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="ui-date-trigger"
            aria-label="Open calendar"
            disabled={disabled}
          >
            <CalendarDays size={16} aria-hidden="true" />
          </Button>
        </PopoverTrigger>
      </span>
      <PopoverContent
        align="end"
        className="ui-calendar-popover"
        aria-label="Choose a date"
      >
        <Suspense
          fallback={
            <div className="ui-calendar-loading" role="status">
              Loading calendar…
            </div>
          }
        >
          <Calendar selected={selected} min={min} max={max} onPick={pick} />
        </Suspense>
        <div className="ui-calendar-footer">
          {!props.required && (
            <Button variant="ghost" size="sm" onClick={() => choose('')}>
              Clear
            </Button>
          )}
          {todayAllowed && (
            <Button variant="ghost" size="sm" onClick={() => pick(new Date())}>
              Today
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
