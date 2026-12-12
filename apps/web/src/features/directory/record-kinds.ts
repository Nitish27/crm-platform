import {
  BriefcaseBusiness,
  ContactRound,
  Kanban,
  UserRoundSearch,
} from 'lucide-react';
import type { DirectoryKind } from '@crm/contracts';

export const recordKinds = {
  lead: { title: 'Lead', icon: UserRoundSearch },
  contact: { title: 'Contact', icon: ContactRound },
  company: { title: 'Company', icon: BriefcaseBusiness },
  deal: { title: 'Deal', icon: Kanban },
} satisfies Record<DirectoryKind, { title: string; icon: typeof Kanban }>;
