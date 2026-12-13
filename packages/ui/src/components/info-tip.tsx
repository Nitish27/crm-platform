import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

/** An explanation that opens on click, so it also works by touch. */
export function InfoTip({
  label,
  children,
}: {
  /** What is explained, for example "How win rate is counted". */
  label: string;
  children: ReactNode;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="ui-info" aria-label={label}>
          <Info size={14} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="ui-info-text" aria-label={label}>
        {children}
      </PopoverContent>
    </Popover>
  );
}
