import type { CallOutcome, MeetingOutcome, RoleKey } from '@crm/contracts';

// Fictional content. Every address uses the reserved `.example` domain, so
// nothing here can reach a real person or company.
export const DEMO_DOMAIN = 'brightwave.example';

export const TEAMMATES: { name: string; role: RoleKey }[] = [
  { name: 'Maya Chen', role: 'ADMIN' },
  { name: 'Daniel Okafor', role: 'MANAGER' },
  { name: 'Sofia Alvarez', role: 'MANAGER' },
  { name: 'Arjun Mehta', role: 'MEMBER' },
  { name: 'Emma Lindqvist', role: 'MEMBER' },
  { name: 'Lucas Moreau', role: 'MEMBER' },
  { name: 'Hannah Weiss', role: 'VIEWER' },
];

// Members are indexes into [owner, ...TEAMMATES].
export const TEAMS = [
  {
    name: 'Sales',
    description: 'New business, from first call to signature.',
    members: [0, 2, 4, 5],
  },
  {
    name: 'Customer Success',
    description: 'Onboarding, renewals and account health.',
    members: [0, 3, 6],
  },
  {
    name: 'Marketing',
    description: 'Campaigns, events and inbound leads.',
    members: [1, 5],
  },
  {
    name: 'Leadership',
    description: 'Weekly forecast and hiring decisions.',
    members: [0, 1, 2, 3],
  },
];

export const COMPANIES: [name: string, industry: string][] = [
  ['Helios Renewables', 'Energy'],
  ['Northwind Freight', 'Logistics'],
  ['Cobalt Health', 'Healthcare'],
  ['Meridian Bank', 'Financial services'],
  ['Larkspur Hotels', 'Hospitality'],
  ['Fernhill Foods', 'Food and beverage'],
  ['Atlas Robotics', 'Manufacturing'],
  ['Juniper Learning', 'Education'],
  ['Saffron Retail Group', 'Retail'],
  ['Pinecrest Realty', 'Real estate'],
  ['Quanta Labs', 'Biotechnology'],
  ['Bluefin Media', 'Media'],
  ['Ironbridge Construction', 'Construction'],
  ['Tidewater Insurance', 'Insurance'],
  ['Solstice Apparel', 'Retail'],
  ['Vector Mobility', 'Automotive'],
  ['Evergreen Clinics', 'Healthcare'],
  ['Lumen Analytics', 'Software'],
  ['Harborview Legal', 'Legal services'],
  ['Copperleaf Mining', 'Mining'],
  ['Orchard Payments', 'Financial services'],
  ['Summit Outdoor', 'Consumer goods'],
  ['Kestrel Aviation', 'Aerospace'],
  ['Willow Creek Farms', 'Agriculture'],
  ['Nimbus Cloudworks', 'Software'],
  ['Redwood Architects', 'Professional services'],
  ['Marigold Events', 'Hospitality'],
  ['Polaris Telecom', 'Telecommunications'],
  ['Cinder Coffee Roasters', 'Food and beverage'],
  ['Sterling Workforce', 'Human resources'],
  ['Delta Water Systems', 'Utilities'],
  ['Opal Dental Partners', 'Healthcare'],
  ['Beacon Nonprofit Network', 'Nonprofit'],
  ['Granite Data Centers', 'Technology'],
  // A long name and an almost empty record, to check how the UI copes.
  [
    'The International Cooperative of Independent Coastal Shipping and Warehousing Operators',
    'Logistics',
  ],
  ['Tern', ''],
];

export const LEAD_COMPANIES = [
  'Aster Travel',
  'Bramble Toys',
  'Crestline Dairy',
  'Dovetail Furniture',
  'Elmwood Schools',
  'Flintlock Security',
  'Gable Roofing',
  'Hazel & Co',
  'Inkwell Press',
  'Jasper Optics',
  'Kite Delivery',
  'Linden Pharmacy',
  'Mosaic Interiors',
  'Nectar Wellness',
  'Onyx Fitness',
  'Pebble Games',
  'Quill Translations',
  'Rowan Veterinary',
  'Sable Cosmetics',
  'Thistle Brewing',
  'Umber Ceramics',
  'Verdant Landscapes',
  'Wren Audio',
  'Yarrow Skincare',
];

export const FIRST_NAMES = [
  'Amelia',
  'Rohan',
  'Grace',
  'Mateo',
  'Yuki',
  'Priya',
  'Oliver',
  'Fatima',
  'Noah',
  'Ingrid',
  'Kwame',
  'Chloe',
  'Diego',
  'Anika',
  'Samuel',
  'Leila',
  'Tomás',
  'Zoe',
  'Vikram',
  'Nora',
  'Ethan',
  'Aisha',
  'Felix',
  'Mei',
  'Jonas',
  'Isabella',
  'Karim',
  'Ruth',
];
export const LAST_NAMES = [
  'Bennett',
  'Kapoor',
  'Tanaka',
  'Rossi',
  'Adeyemi',
  'Novak',
  'Silva',
  'Hughes',
  'Petrov',
  'Iyer',
  'Larsen',
  'Haddad',
  'Murphy',
  'Nguyen',
  'Fischer',
  'Ortega',
  'Sharma',
  'Dubois',
  'Campbell',
  'Kim',
  'Osei',
  'Brandt',
  'Costa',
  'Walker',
  'Reddy',
];
export const JOB_TITLES = [
  'Chief Operating Officer',
  'Head of Operations',
  'IT Director',
  'Procurement Manager',
  'VP Sales',
  'Finance Manager',
  'Customer Support Lead',
  'Product Manager',
  'Founder',
  'Marketing Director',
];

export const LEAD_SOURCES = [
  'Website',
  'Referral',
  'Webinar',
  'LinkedIn',
  'Trade show',
  'Cold outreach',
  'Partner',
];

export const DEAL_NAMES = [
  'annual platform plan',
  'support desk rollout',
  'analytics add-on',
  'regional expansion',
  'data migration project',
  'team onboarding package',
  'integration services',
  'pilot program',
];

export const NOTES: [title: string, body: string][] = [
  [
    'Discovery call',
    'They manage customer requests in three spreadsheets and lose track of who replied last. Main goal is one shared view before the next quarter starts.',
  ],
  [
    'Pricing questions',
    'Asked how pricing changes above 50 seats and whether annual billing is required. Sent the comparison sheet and offered a call with finance.',
  ],
  [
    'Security review started',
    'Their IT team sent a questionnaire with 42 questions.\n\nOpen items:\n- Data residency\n- Single sign-on timeline\n- Backup retention',
  ],
  [
    'Demo feedback',
    'The reporting section landed well. They found the import steps confusing and want to see it again using their own file.',
  ],
  [
    'Decision process',
    'Budget sits with operations, but legal signs last. Expect two weeks between verbal approval and signature.',
  ],
  ['Left a voicemail', 'No answer. Will try again later in the week.'],
  [
    'Competitor mentioned',
    'Currently trialing another tool. Price is similar, so support response time is likely to decide it.',
  ],
];

/** Calls logged on the Activity page, by outcome. */
export const CALL_LOGS: Record<CallOutcome, [title: string, body: string][]> = {
  CONNECTED: [
    [
      'Pricing walkthrough',
      'Budget is approved for this quarter. They want revised pricing with the annual discount by Friday, and a security review with IT next week.',
    ],
    [
      'Renewal check-in',
      'Happy with adoption so far. Asked about adding the support team in February; send a quote for 15 more seats.',
    ],
    [
      'Inbound after the webinar',
      'Interested in pipeline reporting for 40 users. Qualified: budget in Q1, decision by the operations lead.',
    ],
    [
      'Contract questions',
      'Legal wants the liability cap reviewed. Agreed to send our standard terms with the changes marked.',
    ],
  ],
  LEFT_VOICEMAIL: [
    [
      'Follow-up on proposal',
      'Left a voicemail about the proposal. Sent a short email too.',
    ],
  ],
  NO_ANSWER: [['First call', 'No answer. Will try again tomorrow morning.']],
  BUSY: [['Quick check-in', 'Line busy. Trying again after lunch.']],
  WRONG_NUMBER: [
    [
      'Intro call',
      'Number belongs to someone else now. Asked for a new one by email.',
    ],
  ],
};
export const CALL_OUTCOME_ORDER: CallOutcome[] = [
  'CONNECTED',
  'CONNECTED',
  'LEFT_VOICEMAIL',
  'NO_ANSWER',
  'CONNECTED',
  'BUSY',
  'CONNECTED',
  'WRONG_NUMBER',
];

/** Meetings logged on the Activity page, by outcome. */
export const MEETING_LOGS: Record<
  MeetingOutcome,
  [title: string, body: string][]
> = {
  HELD: [
    [
      'Quarterly business review',
      'Reviewed adoption across their teams. They want to expand to two more regions in Q1.',
    ],
    [
      'Onboarding kickoff',
      'Admins trained. Go-live planned for early January, with weekly check-ins until then.',
    ],
    [
      'Product demo',
      'Walked through reporting and imports. Finance joined for the last 20 minutes.',
    ],
  ],
  NO_SHOW: [
    ['Discovery meeting', 'They did not join. Sent two new times by email.'],
  ],
  RESCHEDULED: [
    [
      'Security review',
      'Their IT lead was out. Moved to next Monday at 10:00.',
    ],
  ],
  CANCELLED: [
    [
      'Onsite visit',
      'Cancelled by the customer while their budget is reviewed.',
    ],
  ],
};
export const MEETING_OUTCOME_ORDER: MeetingOutcome[] = [
  'HELD',
  'HELD',
  'RESCHEDULED',
  'HELD',
  'NO_SHOW',
  'CANCELLED',
];

export const TASKS = [
  'Send the revised proposal',
  'Call back about contract terms',
  'Share the security questionnaire',
  'Confirm the demo attendees',
  'Follow up on the unpaid invoice question',
  'Prepare the renewal summary',
  'Introduce the onboarding lead',
  'Check whether legal has signed off',
  'Send the case study they asked for',
];

export const TASK_STAGES = [
  'TODO',
  'IN_PROGRESS',
  'TODO',
  'WAITING',
  'TODO',
] as const;
export const TASK_PRIORITIES = ['NORMAL', 'HIGH', 'NORMAL', 'LOW'] as const;

export const TAGS = [
  'Priority',
  'Enterprise',
  'Renewal',
  'At risk',
  'Champion',
  'Event 2026',
  'Needs legal',
];

export const FILES: [name: string, content: string][] = [
  [
    'call-notes.txt',
    'Call notes\n\n- Wants a single customer view\n- Needs sign-off from finance\n- Prefers email over phone\n',
  ],
  [
    'requirements.txt',
    'Requirements\n\n1. Import existing contacts\n2. Weekly pipeline report\n3. Role-based access\n',
  ],
  [
    'implementation-plan-draft-v3-with-customer-comments.txt',
    'Week 1: import data\nWeek 2: configure pipelines\nWeek 3: train the team\n',
  ],
];

export const EMAIL_TEMPLATES = [
  {
    name: 'Introduction',
    subject: 'Hello from {{workspace}}',
    body: 'Hi {{firstName}},\n\nThanks for your interest in {{workspace}}. Would a short call this week suit you?\n\nBest regards',
  },
  {
    name: 'Demo follow-up',
    subject: 'Next steps after our demo',
    body: 'Hi {{firstName}},\n\nThank you for joining the demo. I have attached the points we agreed and will call you on Thursday.\n\nBest regards',
  },
  {
    name: 'Renewal reminder',
    subject: 'Your {{workspace}} renewal',
    body: 'Hi {{firstName}},\n\nYour plan renews next month. Reply to this email if you would like to review it together.\n\nBest regards',
  },
];

export const MEETING_TITLES = [
  'Product demo',
  'Proposal review',
  'Quarterly check-in',
  'Kickoff call',
  'Contract walkthrough',
  'Renewal planning',
];

export const RECAP = {
  title: 'Meeting recap',
  body: 'The team reviewed the rollout plan and agreed on a phased start.\n\nDecisions\n- Begin with the support team\n- Review progress after two weeks\n\nAction items\n- Send the import template\n- Book the training session',
};
