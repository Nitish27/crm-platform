import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { teamInputSchema, type TeamInput, type TeamView } from '@crm/contracts';
import type { z } from 'zod';
import { useNavigate } from '@tanstack/react-router';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Label,
  toast,
} from '@crm/ui';
import { AuthField } from '../auth/auth-field';
import { AuthFeedback } from '../auth/auth-feedback';
import { AuthApiError } from '../auth/api';
import type { CollaborationContext } from './collaboration-access';
import { createTeam, updateTeam } from './api';
import { refreshCollaboration } from './queries';
import { focusPageHeading } from './dialog-focus';

export function TeamFormDialog({
  context,
  team,
  close,
}: {
  context: CollaborationContext;
  team?: TeamView | undefined;
  close: () => void;
}) {
  const navigate = useNavigate();
  const form = useForm<z.input<typeof teamInputSchema>, unknown, TeamInput>({
    resolver: zodResolver(teamInputSchema),
    defaultValues: {
      name: team?.name ?? '',
      description: team?.description ?? '',
    },
  });
  const action = useMutation({
    mutationFn: (input: TeamInput) =>
      team ? updateTeam(context, team.id, input) : createTeam(context, input),
    onSuccess: async (result) => {
      close();
      toast.success(team ? 'Team updated' : 'Team created');
      await refreshCollaboration(context.userId);
      if (!team)
        await navigate({
          to: '/teams/$teamId',
          params: { teamId: result.team.id },
        });
    },
    onError: (error) => {
      if (error instanceof AuthApiError && error.fields?.name)
        form.setError(
          'name',
          { message: error.fields.name },
          { shouldFocus: true },
        );
    },
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent onCloseAutoFocus={focusPageHeading}>
        <DialogTitle className="ui-dialog-title">
          {team ? 'Edit team' : 'Create a team'}
        </DialogTitle>
        <DialogDescription className="ui-dialog-description">
          Give this team a name and a short description. Team membership does
          not change anyone’s workspace role.
        </DialogDescription>
        <form
          noValidate
          className="auth-form"
          onSubmit={form.handleSubmit((input) => action.mutate(input))}
        >
          <AuthField
            id="team-name"
            label="Team name"
            maxLength={100}
            {...form.register('name')}
            error={form.formState.errors.name?.message}
          />
          <div className="auth-field">
            <Label htmlFor="team-description">Description</Label>
            <textarea
              id="team-description"
              className="collaboration-textarea"
              maxLength={500}
              {...form.register('description')}
              aria-invalid={Boolean(form.formState.errors.description)}
              aria-describedby={
                form.formState.errors.description
                  ? 'team-description-error'
                  : undefined
              }
            />
            {form.formState.errors.description && (
              <p className="auth-field-error" id="team-description-error">
                {form.formState.errors.description.message}
              </p>
            )}
          </div>
          <AuthFeedback error={action.error} />
          <div className="dialog-actions">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button type="submit" disabled={action.isPending}>
              {action.isPending
                ? 'Saving team…'
                : team
                  ? 'Save team'
                  : 'Create team'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
