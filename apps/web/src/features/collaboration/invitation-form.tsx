import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { invitationInputSchema, type InvitationInput } from '@crm/contracts';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@crm/ui';
import { Plus } from 'lucide-react';
import { AuthField } from '../auth/auth-field';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from './collaboration-access';
import { inviteMember } from './api';
import { collaborationSuccess } from './queries';
import { RoleField } from './role-field';
import { focusPageHeading } from './dialog-focus';

export function InvitationForm({ context }: { context: CollaborationContext }) {
  const [open, setOpen] = useState(false);
  const form = useForm<InvitationInput>({
    resolver: zodResolver(invitationInputSchema),
    defaultValues: {
      email: '',
      roleId:
        context.access.assignableRoles.find((role) => role.key === 'MEMBER')
          ?.id ??
        context.access.assignableRoles[0]?.id ??
        '',
    },
  });
  const action = useMutation({
    mutationFn: (input: InvitationInput) => inviteMember(context, input),
    onSuccess: collaborationSuccess(context.userId, 'Invitation queued', () => {
      form.reset();
      setOpen(false);
    }),
  });
  const roleId = useWatch({ control: form.control, name: 'roleId' });
  const privileged =
    context.access.assignableRoles.find((role) => role.id === roleId)?.key ===
    'OWNER';
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) action.reset();
      }}
    >
      <Button onClick={() => setOpen(true)}>
        <Plus size={16} aria-hidden="true" />
        Invite member
      </Button>
      <DialogContent onCloseAutoFocus={focusPageHeading}>
        <DialogTitle className="ui-dialog-title">Invite a member</DialogTitle>
        <DialogDescription className="ui-dialog-description">
          Send a seven-day invitation to join {context.organizationName}. They
          must verify this email before joining.
        </DialogDescription>
        <form
          noValidate
          className="auth-form"
          onSubmit={form.handleSubmit((input) => action.mutate(input))}
        >
          <AuthField
            id="invite-email"
            label="Email address"
            type="email"
            autoComplete="email"
            maxLength={254}
            {...form.register('email')}
            error={form.formState.errors.email?.message}
          />
          <RoleField
            id="invite-role"
            roles={context.access.assignableRoles}
            {...form.register('roleId')}
            error={form.formState.errors.roleId?.message}
          />
          {privileged && (
            <p className="collaboration-warning">
              An owner can manage every member and grant ownership. Send this
              role only to someone you trust with the workspace.
            </p>
          )}
          <AuthFeedback error={action.error} />
          <div className="dialog-actions">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button type="submit" disabled={action.isPending}>
              {action.isPending ? 'Queueing invitation…' : 'Send invitation'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
