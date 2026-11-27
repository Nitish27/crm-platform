import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { reauthenticationSchema } from '@crm/contracts';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  toast,
} from '@crm/ui';
import { AuthField } from '../auth/auth-field';
import { AuthFeedback } from '../auth/auth-feedback';
import { revokeOtherSessions } from '../auth/api';

export function RevokeOthersDialog({ disabled }: { disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const form = useForm<{ password: string }>({
    resolver: zodResolver(reauthenticationSchema),
    defaultValues: { password: '' },
  });
  const action = useMutation({
    mutationFn: ({ password }: { password: string }) =>
      revokeOtherSessions(password),
    onSuccess: async () => {
      form.reset();
      setOpen(false);
      await client.invalidateQueries({ queryKey: ['account', 'sessions'] });
      toast.success('Other sessions ended');
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) {
          form.reset();
          action.reset();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="secondary" disabled={disabled}>
          End other sessions
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="ui-dialog-title">
          Sign out other browsers
        </DialogTitle>
        <DialogDescription className="ui-dialog-description">
          Confirm your password to end every session except this one.
        </DialogDescription>
        <form
          noValidate
          className="auth-form"
          onSubmit={form.handleSubmit((input) => action.mutate(input))}
        >
          <AuthField
            id="reauth-password"
            label="Current password"
            type="password"
            autoComplete="current-password"
            {...form.register('password')}
            error={form.formState.errors.password?.message}
          />
          <AuthFeedback error={action.error} />
          <div className="dialog-actions">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button type="submit" disabled={action.isPending}>
              {action.isPending ? 'Ending sessions…' : 'Confirm sign out'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
