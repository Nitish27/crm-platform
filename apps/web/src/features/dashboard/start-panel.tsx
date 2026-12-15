import { Link } from '@tanstack/react-router';
import { Button } from '@crm/ui';
import { useShellStore } from '../../app/stores/shell-store';
import type { CollaborationContext } from '../collaboration/collaboration-access';
import { creatableRecords } from '../crm/creatable-records';

const texts = {
  lead: {
    title: 'Add your first lead',
    text: 'Leads fill the funnel and show which sources work.',
    action: 'Add lead',
  },
  deal: {
    title: 'Add your first deal',
    text: 'Deals fill the pipeline, the forecast and won value.',
    action: 'Add deal',
  },
} as const;

/** Replaces a page of zeros while the workspace has no leads or deals. */
export function StartPanel({ context }: { context: CollaborationContext }) {
  const creatable = creatableRecords(context).map(({ kind }) => kind);
  const { permissions } = context.access;
  return (
    <section
      className="dash-widget dash-start"
      aria-labelledby="dashboard-start"
    >
      <h2 id="dashboard-start">Your numbers start with your first records</h2>
      <p>
        Nothing is hidden or broken. This workspace has no leads or deals you
        can read yet, so there is nothing to count.
      </p>
      <ol>
        {(['lead', 'deal'] as const)
          .filter((kind) => creatable.includes(kind))
          .map((kind) => (
            <li key={kind}>
              <div>
                <strong>{texts[kind].title}</strong>
                <span>{texts[kind].text}</span>
              </div>
              <Button
                variant="secondary"
                onClick={() =>
                  useShellStore.getState().startCreating({ kind, name: '' })
                }
              >
                {texts[kind].action}
              </Button>
            </li>
          ))}
        {permissions.includes('directory.import') && (
          <li>
            <div>
              <strong>Bring in existing records</strong>
              <span>
                Import leads, contacts, companies and deals from CSV files.
              </span>
            </div>
            <Button asChild variant="secondary">
              <Link to="/directory">Open all records</Link>
            </Button>
          </li>
        )}
        {permissions.includes('sales.targets.manage') && (
          <li>
            <div>
              <strong>Set a monthly target</strong>
              <span>The dashboard then shows how far along you are.</span>
            </div>
            <Button asChild variant="secondary">
              <Link to="/sales">Open Sales</Link>
            </Button>
          </li>
        )}
      </ol>
    </section>
  );
}
