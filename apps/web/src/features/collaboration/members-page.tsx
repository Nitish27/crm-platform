import { PageHeader } from '../../app/components/page-header';
import { SettingsLayout } from '../settings/settings-layout';
import { CollaborationAccess } from './collaboration-access';
import { MemberList } from './member-list';
import { InvitationForm } from './invitation-form';
import { InvitationList } from './invitation-list';

export function MembersPage() {
  return (
    <SettingsLayout>
      <CollaborationAccess permission="members.read">
        {(context) => (
          <div className="collaboration-page">
            <PageHeader
              eyebrow="PEOPLE & ACCESS"
              title="Members"
              description={`The people building ${context.organizationName}, together.`}
              actions={
                context.access.permissions.includes('members.invite') && (
                  <InvitationForm context={context} />
                )
              }
            />
            <MemberList context={context} />
            {context.access.permissions.includes('members.invite') && (
              <InvitationList context={context} />
            )}
            <p className="collaboration-footnote">
              Role changes apply immediately. A workspace must always keep at
              least one owner.
            </p>
          </div>
        )}
      </CollaborationAccess>
    </SettingsLayout>
  );
}
