import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  Tooltip,
  toast,
} from '@crm/ui';
import { Info, Sparkles } from 'lucide-react';
import { useShellStore } from '../../app/stores/shell-store';
import { GuideSection } from './guide-section';

export function InteractionExamples() {
  return (
    <GuideSection
      id="interactions"
      title="Small details. Clear actions."
      description="Consistent controls, useful feedback, and focus that stays where it belongs."
    >
      <div className="example-actions">
        <Button
          onClick={() =>
            toast.success('Success notification', {
              description: 'An accessible confirmation preview.',
            })
          }
        >
          <Sparkles size={16} aria-hidden="true" />
          Show success toast
        </Button>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">Preview dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle className="ui-dialog-title">
              A little more focus
            </DialogTitle>
            <DialogDescription className="ui-dialog-description">
              This dialog keeps keyboard focus inside, closes with Escape, and
              returns focus to its trigger.
            </DialogDescription>
            <DialogClose asChild>
              <Button>Done</Button>
            </DialogClose>
          </DialogContent>
        </Dialog>
        <Button
          variant="ghost"
          onClick={() => useShellStore.getState().setCommandOpen(true)}
        >
          Open command menu
        </Button>
        <Button disabled>Disabled action</Button>
        <Tooltip label="Helpful context, with keyboard support" side="top">
          <Button variant="ghost" size="icon" aria-label="Helpful context">
            <Info size={18} aria-hidden="true" />
          </Button>
        </Tooltip>
      </div>
      <p className="example-caption">
        These controls demonstrate the shared components. No customer records
        are created or modified.
      </p>
    </GuideSection>
  );
}
