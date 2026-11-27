import { useMutation } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { memberRoleInputSchema, type MemberView } from '@crm/contracts';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@crm/ui';
import { AuthFeedback } from '../auth/auth-feedback';
import type { CollaborationContext } from './collaboration-access';
import { changeMemberRole } from './api';
import { collaborationSuccess } from './queries';
import { RoleField } from './role-field';
import { focusPageHeading } from './dialog-focus';

export function MemberRoleDialog({
  context,
  member,
  close,
}: {
  context: CollaborationContext;
  member: MemberView;
  close: () => void;
}) {
  const form = useForm<{ roleId: string }>({
    resolver: zodResolver(memberRoleInputSchema),
    defaultValues: { roleId: member.role.id },
  });
  const action = useMutation({
    mutationFn: (input: { roleId: string }) =>
      changeMemberRole(context, member.id, input.roleId),
    onSuccess: collaborationSuccess(
      context.userId,
      'Member role updated',
      close,
    ),
  });
  const selectedRoleId = useWatch({ control: form.control, name: 'roleId' });
  const owner =
    context.access.assignableRoles.find((role) => role.id === selectedRoleId)
      ?.key === 'OWNER';
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent onCloseAutoFocus={focusPageHeading}>
        <DialogTitle className="ui-dialog-title">
          Change member role
        </DialogTitle>
        <DialogDescription className="ui-dialog-description">
          Choose the access level for {member.user.email}. Changes apply
          immediately.
        </DialogDescription>
        <form
          className="auth-form"
          noValidate
          onSubmit={form.handleSubmit((input) => action.mutate(input))}
        >
          <RoleField
            id="member-role"
            label="New role"
            roles={context.access.assignableRoles}
            {...form.register('roleId')}
            error={form.formState.errors.roleId?.message}
          />
          {owner && (
            <p className="collaboration-warning">
              You are granting ownership, including control over members and
              other owners.
            </p>
          )}
          <AuthFeedback error={action.error} />
          <div className="dialog-actions">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button
              type="submit"
              disabled={action.isPending || !member.canChangeRole}
            >
              {action.isPending ? 'Saving role…' : 'Save role'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
