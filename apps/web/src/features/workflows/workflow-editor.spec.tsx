import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';
import type { WorkflowInput } from '@crm/contracts';
import { queryClient } from '../../app/query-client';
import { context, startWorkspace } from '../../test/workspace';
import { WorkflowEditor } from './workflow-editor';

beforeEach(startWorkspace);

const draft = (
  definition: Partial<WorkflowInput['definition']>,
): WorkflowInput => ({
  name: 'Follow up',
  definition: {
    trigger: { kind: 'LEAD_CREATED', status: null },
    delayMinutes: 0,
    requireApproval: false,
    actions: [{ kind: 'CREATE_TASK', title: 'Call', dueInDays: 1 }],
    ...definition,
  },
});

it.each([
  [
    'a scheduled lead',
    draft({
      trigger: {
        kind: 'SCHEDULED',
        leadId: '',
        at: '2027-01-01T09:00:00Z',
        status: null,
      },
    }),
    'Choose a lead.',
  ],
  [
    'an assignee',
    draft({ actions: [{ kind: 'ASSIGN_LEAD', membershipId: '' }] }),
    'Choose who to assign the lead to.',
  ],
])('names the missing choice when %s is empty', async (_, input, message) => {
  const saved = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <WorkflowEditor
        context={context}
        draft={input}
        onSave={saved}
        onCancel={() => {}}
      />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
  expect(await screen.findByText(message)).toBeVisible();
  expect(saved).not.toHaveBeenCalled();
});
