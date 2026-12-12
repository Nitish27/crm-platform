import { DayPicker } from 'react-day-picker';

/** Loaded on demand by DatePicker, so pages without dates stay light. */
export default function Calendar({
  selected,
  min,
  max,
  onPick,
}: {
  selected: Date | undefined;
  min: Date | undefined;
  max: Date | undefined;
  onPick: (day: Date) => void;
}) {
  return (
    <DayPicker
      autoFocus
      className="ui-calendar"
      mode="single"
      showOutsideDays
      selected={selected}
      {...(selected ? { defaultMonth: selected } : {})}
      disabled={[
        ...(min ? [{ before: min }] : []),
        ...(max ? [{ after: max }] : []),
      ]}
      onDayClick={(day, modifiers) => {
        if (!modifiers.disabled) onPick(day);
      }}
    />
  );
}
