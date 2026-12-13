import type { ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@crm/ui';

export function CrmDialog({
  title,
  description,
  close,
  pending,
  returnFocus,
  children,
}: {
  title: string;
  description: string;
  close: () => void;
  pending: boolean;
  returnFocus: string;
  children: ReactNode;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <DialogContent
        className="crm-dialog"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          (
            document.getElementById(returnFocus) ??
            document.querySelector<HTMLElement>('#main h1')
          )?.focus();
        }}
      >
        <DialogTitle className="ui-dialog-title">{title}</DialogTitle>
        <DialogDescription className="ui-dialog-description">
          {description}
        </DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}
