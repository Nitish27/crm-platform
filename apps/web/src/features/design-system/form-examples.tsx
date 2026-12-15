import { useState } from 'react';
import {
  Button,
  CheckboxField,
  ComboboxField,
  DateField,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  SelectField,
  TextareaField,
  TextField,
} from '@crm/ui';
import { timeZoneOptions } from '../settings/time-zones';
import { GuideSection } from './guide-section';

const stages = ['Qualified', 'Proposal', 'Negotiation'].map((label) => ({
  value: label.toLowerCase(),
  label,
}));

function ExampleFields({ prefix }: { prefix: string }) {
  const [zone, setZone] = useState('UTC');
  const [showError, setShowError] = useState(true);
  return (
    <div className="form-examples">
      <TextField
        id={`${prefix}-text`}
        label="Text"
        hint="A hint explains what to enter."
        placeholder="e.g. Website redesign"
      />
      <TextField
        id={`${prefix}-error`}
        label="Text with an error"
        defaultValue="northstar"
        error={showError ? 'Enter a full email address.' : undefined}
        onChange={(event) => setShowError(!event.target.value.includes('@'))}
      />
      <SelectField
        id={`${prefix}-select`}
        label="Select"
        optional
        placeholder="Any stage"
        options={stages}
      />
      <ComboboxField
        id={`${prefix}-combobox`}
        label="Searchable select"
        value={zone}
        onValueChange={setZone}
        options={timeZoneOptions()}
        searchPlaceholder="Search time zones"
      />
      <DateField id={`${prefix}-date`} label="Date" />
      <DateField id={`${prefix}-time`} label="Date and time" time />
      <TextareaField id={`${prefix}-textarea`} label="Long text" rows={3} />
      <CheckboxField id={`${prefix}-checkbox`} label="Checkbox" />
    </div>
  );
}

export function FormExamples() {
  return (
    <GuideSection
      id="forms"
      title="One set of fields"
      description="Every form uses these fields. The label, hint, error and keyboard behavior come with them."
    >
      <ExampleFields prefix="kit" />
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="secondary">Preview fields in a dialog</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle className="ui-dialog-title">
            Fields in a dialog
          </DialogTitle>
          <DialogDescription className="ui-dialog-description">
            Lists and calendars open above the dialog and keep the keyboard.
          </DialogDescription>
          <ExampleFields prefix="kit-dialog" />
          <DialogClose asChild>
            <Button>Done</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </GuideSection>
  );
}
