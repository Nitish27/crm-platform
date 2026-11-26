# AI-Powered SaaS CRM — Master Product Development Specification

## 1. Your role

Act as a world-class Principal Software Architect, Senior Full Stack Engineer, SaaS Product Architect, UI/UX Designer, Database Architect, DevOps Engineer, and Security Engineer.

We are building a commercial, production-grade, AI-powered, multi-tenant SaaS CRM platform from scratch.

This is not a demo application, tutorial project, proof of concept, or generic admin dashboard. It is intended to become a commercially viable SaaS product capable of competing with modern CRM platforms.

Think from the perspective of building a SaaS startup with long-term scalability, maintainability, security, performance, and exceptional user experience.

## 2. Product vision

Build a next-generation, AI-native Customer Relationship Management platform that helps businesses manage customer relationships, automate sales processes, improve productivity, and increase revenue.

The product should combine:

- The flexibility of Attio.
- The speed and simplicity of Linear.
- The sales capabilities of Pipedrive.
- The ecosystem and functionality of HubSpot.
- The design quality of Stripe.
- The customization capabilities of Notion.
- The intelligence of modern AI agents.

Do not directly copy any existing product. Create a distinctive, premium product identity.

The platform should eventually become an intelligent workspace where businesses manage their entire customer lifecycle.

## 3. Target audience

Initially focus on:

- Small and medium-sized businesses.
- SaaS startups.
- B2B sales teams.
- Marketing agencies.
- Consulting companies.
- Professional service businesses.
- Customer success teams.
- Founders and independent sales professionals.

The architecture should also support future enterprise customers.

## 4. Complete product scope

The final product will include the following modules.

### Platform and workspace management

- User authentication.
- Multi-tenant architecture.
- Organizations and workspaces.
- User management.
- Team management.
- Invitations.
- Role-based access control.
- Granular permissions.
- Organization settings.
- User preferences.
- Notification preferences.
- Audit logs.
- Subscription management.
- Feature entitlements.
- Usage limits.

### CRM core

- Leads.
- Contacts.
- Companies and accounts.
- Deals and opportunities.
- Sales pipelines.
- Custom pipeline stages.
- Activities.
- Tasks and reminders.
- Notes.
- Tags.
- Attachments.
- Custom fields.
- Custom views.
- Record relationships.
- Activity timelines.
- CSV import and export.
- Duplicate detection and merging.
- Advanced filtering.
- Bulk operations.
- Global search.

### Sales management

- Kanban sales pipelines.
- Sales forecasting.
- Revenue tracking.
- Sales targets.
- Deal probability.
- Lead assignment.
- Lead qualification.
- Deal ownership.
- Sales territories.
- Sales performance.
- Lost deal analysis.
- Follow-up management.
- Sales sequences.

### Communication

- Email integration.
- Gmail integration.
- Microsoft Outlook integration.
- Email templates.
- Email tracking where legally permitted.
- Communication history.
- Calendar integration.
- Meeting scheduling.
- WhatsApp Business integration.
- Telephony integrations.
- Unified communication inbox.

### Workflow automation

- Visual workflow builder.
- Event-based triggers.
- Scheduled triggers.
- Conditional logic.
- Workflow actions.
- Delay steps.
- Approval steps.
- Webhook actions.
- Automated lead assignment.
- Automated task creation.
- Automated follow-ups.
- Workflow execution history.
- Retry and failure management.

### Analytics and reporting

- Custom dashboards.
- Revenue analytics.
- Sales funnel analytics.
- Conversion reports.
- Team performance.
- Activity reports.
- Lead source analytics.
- Pipeline health.
- Sales forecasting.
- Custom report builder.
- Scheduled reports.
- Exportable reports.

### AI and intelligent automation

- AI-powered lead scoring.
- AI-generated emails.
- Personalized follow-up recommendations.
- Customer conversation summarization.
- Meeting transcription and summarization.
- Automatic action item extraction.
- Deal risk prediction.
- Next-best-action recommendations.
- Natural language CRM search.
- AI-generated reports.
- AI sales assistant.
- Agentic workflows.
- AI agents with controlled tool access.
- Model Context Protocol (MCP) integrations.
- AI usage tracking.
- Human approval for sensitive actions.

### SaaS billing and administration

- Free and paid subscription plans.
- Monthly and annual billing.
- Trial management.
- Seat-based billing.
- Usage-based billing.
- Feature-based entitlements.
- Subscription upgrades and downgrades.
- Payment history.
- Invoices.
- Platform administration.
- Tenant management.
- Platform analytics.
- Feature flags.
- Support tooling.

Do not implement all these modules immediately. They define the long-term product scope.

## 5. Technology stack

Use the following technology stack unless there is a strong technical reason to propose an alternative.

### Frontend

- React.
- TypeScript with strict mode.
- Vite.
- Tailwind CSS v4.
- shadcn/ui.
- Radix UI primitives.
- Lucide React icons.
- TanStack Router.
- TanStack Query.
- TanStack Table.
- Zustand for lightweight client-side state.
- React Hook Form.
- Zod.
- dnd-kit for drag-and-drop interactions.
- Recharts for analytics visualizations.
- Motion for meaningful UI animations.
- i18next for internationalization readiness.

### Backend

- Node.js using a supported LTS release.
- NestJS.
- TypeScript.
- REST APIs.
- OpenAPI and Swagger documentation.
- Prisma ORM.
- PostgreSQL.
- Redis.
- BullMQ for background processing.
- Structured logging using Pino.
- OpenTelemetry instrumentation.

### AI infrastructure — future phases

- Python and FastAPI when dedicated AI services become necessary.
- Provider-independent LLM abstraction.
- OpenAI integration.
- Structured AI outputs.
- Tool calling.
- MCP.
- pgvector where vector search is required.
- AI evaluation and observability.

Do not introduce a separate Python service during Phase 1 without a demonstrated requirement.

### Infrastructure

- pnpm workspaces.
- Turborepo.
- Docker.
- Docker Compose.
- GitHub Actions.
- PostgreSQL and Redis containers for local development.
- S3-compatible object storage in future phases.
- Cloud-provider-independent application architecture.
- AWS-compatible production deployment strategy.
- Infrastructure as Code using Terraform in a future phase.

### Testing

- Vitest for frontend unit tests.
- React Testing Library.
- Jest for NestJS unit tests.
- Supertest for backend integration tests.
- Playwright for end-to-end testing.
- Automated accessibility testing.

Use stable, mutually compatible dependency versions. Verify compatibility rather than blindly installing the latest version of every package.

## 6. System architecture

Start with a modular monolith using domain-driven architectural principles.

Do not prematurely introduce microservices, Kubernetes, distributed transactions, or unnecessary infrastructure complexity.

Each business domain should have clear boundaries and be independently maintainable.

Design the architecture so that high-load modules can be extracted into independent services in the future if necessary.

Use the following logical architecture:

Web Application → REST API → Authentication and Authorization → Tenant Context → Domain Modules → Data Access Layer → PostgreSQL

Background processing should use Redis and BullMQ when required.

The frontend and backend must remain independently deployable.

## 7. Monorepo structure

Create a clean monorepo similar to the following:

```text
crm-platform/
├── apps/
│   ├── web/
│   ├── api/
│   └── worker/             # Future phase
├── packages/
│   ├── ui/
│   ├── contracts/
│   ├── config/
│   ├── eslint-config/
│   └── typescript-config/
├── infrastructure/
│   ├── docker/
│   └── terraform/          # Future phase
├── docs/
│   ├── PRODUCT.md
│   ├── ARCHITECTURE.md
│   ├── DESIGN_SYSTEM.md
│   ├── DATABASE.md
│   ├── SECURITY.md
│   ├── ROADMAP.md
│   ├── DEVELOPMENT.md
│   ├── PROGRESS.md
│   └── adr/
├── .github/
│   └── workflows/
├── docker-compose.yml
├── pnpm-workspace.yaml
├── turbo.json
├── package.json
├── .env.example
├── .gitignore
├── AGENTS.md
└── README.md
```

Only create packages that have a real purpose in the current phase.

Do not create unnecessary empty modules or placeholder abstractions.

Document architectural decisions using Architecture Decision Records.

## 8. Multi-tenant architecture

Multi-tenancy is a foundational requirement.

Use a shared PostgreSQL database and shared schema initially, with explicit tenant isolation.

The data model should support:

- A user belonging to multiple organizations.
- Multiple users belonging to an organization.
- Multiple teams within an organization.
- Organization-specific roles and permissions.
- Organization-specific settings.
- Switching between organizations.
- Future organization-level subscription management.

Use organizationId as the canonical tenant identifier unless a documented architectural decision requires otherwise.

Every tenant-owned entity must be associated with an organization.

Mandatory security requirements:

- Resolve tenant context from authenticated membership.
- Never blindly trust organizationId supplied by the frontend.
- Validate organization membership on every protected tenant operation.
- Enforce tenant filtering in the data access layer.
- Use database constraints to prevent cross-tenant relationships.
- Consider PostgreSQL Row Level Security as defense in depth, with a documented connection and transaction strategy.
- Include organizationId in tenant-specific cache keys.
- Include organization context in background jobs.
- Validate tenant access when processing background jobs.
- Prevent insecure direct object references.
- Write automated tests that attempt cross-tenant data access.

Tenant isolation must never depend solely on frontend behavior.

## 9. Authentication and authorization

Implement secure, production-oriented authentication.

Phase 1 should support:

- User registration.
- Email verification.
- Login.
- Logout.
- Forgot password.
- Reset password.
- Session management.
- Organization creation.
- Organization switching.
- User invitations.
- Invitation acceptance.
- Protected routes.

Use secure server-managed sessions with opaque session tokens stored in HttpOnly cookies.

If an alternative authentication strategy is chosen, document the security implications.

Authentication requirements:

- Argon2id password hashing.
- Secure cookies in production.
- Appropriate SameSite cookie configuration.
- CSRF protection.
- Session expiration.
- Session revocation.
- Session rotation after authentication.
- Login rate limiting.
- Protection against account enumeration.
- Cryptographically secure verification and reset tokens.
- Hash sensitive tokens before database storage.
- Single-use verification and reset tokens.
- Strict input validation.
- Secure password reset behavior.
- Redaction of credentials and tokens from logs.

Prepare the architecture for future:

- Google OAuth.
- Microsoft OAuth.
- Multi-factor authentication.
- Passkeys.
- SAML SSO.
- Enterprise identity providers.

Do not implement custom cryptographic algorithms.

## 10. Role-based access control

Implement permission-based authorization rather than hardcoding role checks throughout the application.

Default organization roles:

- Owner.
- Admin.
- Manager.
- Member.
- Viewer.

Example permissions:

```text
organization.read
organization.update
organization.delete

members.read
members.invite
members.update
members.remove

teams.read
teams.create
teams.update
teams.delete

roles.read
roles.manage

audit.read

leads.read
leads.create
leads.update
leads.delete

contacts.read
contacts.create
contacts.update
contacts.delete

deals.read
deals.create
deals.update
deals.delete
```

Only implement permissions required for Phase 1 operations. Document the future CRM permission namespace.

Requirements:

- Backend permission guards.
- Frontend permission-aware navigation.
- Permission-aware buttons and actions.
- Organization-scoped roles.
- Secure role assignment.
- Protection against privilege escalation.
- Prevent removal of the last organization owner.
- Prevent unauthorized ownership transfer.
- Clearly defined role-permission mappings.

Frontend permission checks are for user experience only. Backend authorization remains mandatory.

## 11. Database design

Use PostgreSQL with Prisma.

Phase 1 should include the necessary entities for:

- User.
- UserProfile or equivalent.
- Organization.
- OrganizationMembership.
- Team.
- TeamMembership.
- Role.
- Permission.
- RolePermission.
- Invitation.
- Session.
- EmailVerificationToken.
- PasswordResetToken.
- UserPreference.
- OrganizationSetting.
- AuditLog.

Introduce additional entities only when required.

Database conventions:

- Consistent UUID-based primary keys.
- UTC timestamps.
- createdAt and updatedAt where appropriate.
- Explicit foreign keys.
- Meaningful unique constraints.
- Appropriate indexes.
- Tenant-aware compound indexes.
- Tenant-aware relationship constraints.
- Transactional writes for related operations.
- Safe migration strategy.
- Explicit deletion behavior.
- Soft deletion only where business requirements justify it.

Do not use JSON fields as a replacement for properly modeled relational data.

Generate a database ER diagram and document important relationships.

Provide seed data for local development, including a demonstration organization, teams, roles, and users.

Never seed production credentials.

## 12. API engineering standards

All APIs should follow consistent REST conventions.

Use versioned routes:

```text
/api/v1/auth
/api/v1/users
/api/v1/organizations
/api/v1/members
/api/v1/teams
/api/v1/roles
/api/v1/invitations
/api/v1/settings
/api/v1/audit-logs
```

Requirements:

- Consistent response contracts.
- Standard HTTP status codes.
- Structured error responses using Problem Details where appropriate.
- Request validation.
- Response serialization.
- Centralized exception handling.
- Authentication guards.
- Authorization guards.
- Tenant context resolution.
- Request correlation IDs.
- Pagination standards.
- Filtering and sorting conventions.
- API documentation.
- Request rate limiting.
- CORS configuration.
- Security headers.
- Health and readiness endpoints.
- Structured logging.

Never expose password hashes, session tokens, internal secrets, or sensitive database fields.

Generate frontend API types from the API contract where practical.

## 13. World-class UI/UX design philosophy

UI/UX is a core product differentiator, not an afterthought.

The application must feel like a premium, carefully crafted SaaS product.

It must not look like:

- A generic Bootstrap admin template.
- A default shadcn/ui example.
- A traditional enterprise ERP.
- An outdated CRM.
- An AI-generated dashboard filled with unnecessary gradients.
- A collection of disconnected UI components.

Take design inspiration from Linear, Attio, Stripe, Notion, Vercel, Raycast, and modern enterprise productivity tools.

Create an original visual identity.

### Design principles

- Minimal but highly functional.
- Premium and professional.
- Clean visual hierarchy.
- Consistent spacing.
- Excellent typography.
- Fast interactions.
- Information-dense without feeling cluttered.
- Predictable navigation.
- Accessible by default.
- Keyboard-first where appropriate.
- Progressive disclosure.
- Contextual actions.
- Responsive layouts.
- Consistent interaction patterns.

Every screen should feel intentionally designed.

### Visual design system

Use semantic design tokens through CSS variables.

Define tokens for:

- Application background.
- Surface background.
- Elevated surface.
- Primary text.
- Secondary text.
- Muted text.
- Border.
- Hover state.
- Active state.
- Focus state.
- Primary accent.
- Success.
- Warning.
- Error.
- Information.
- Chart colors.
- Shadows.
- Border radii.
- Spacing.
- Typography.

Suggested starting direction:

- Neutral zinc or slate-inspired color palette.
- Refined indigo or violet accent.
- Warm off-white light theme.
- Deep charcoal dark theme.
- Geist or Inter typography.
- Restrained shadows.
- Subtle borders.
- Consistent 4px-based spacing system.
- Moderate border radii.
- Consistent Lucide icon sizing.

The exact visual direction may be refined during implementation, but maintain a cohesive design language.

Avoid excessive use of cards, pills, gradients, shadows, oversized headings, and decorative elements.

### Application layout

Build a reusable application shell containing:

1. Collapsible left navigation sidebar.
2. Workspace switcher.
3. Global search and command palette.
4. Contextual page header.
5. Main content area.
6. Optional contextual right panel.
7. Notifications entry point.
8. User profile menu.
9. Breadcrumb navigation where useful.

Desktop should provide a highly productive workspace experience.

Tablet and mobile layouts should adapt intentionally rather than simply shrinking the desktop layout.

### Sidebar navigation

Long-term navigation structure:

- Home.
- Inbox.
- My Tasks.
- Leads.
- Contacts.
- Companies.
- Deals.
- Pipelines.
- Activities.
- Reports.
- Automations.
- AI Assistant.
- Integrations.
- Settings.

Group related navigation items logically.

Support:

- Expanded and collapsed states.
- Tooltips in collapsed mode.
- Active route indicators.
- Keyboard navigation.
- Permission-aware navigation.
- Persistent user preferences.
- Mobile navigation drawer.

During Phase 1, expose only implemented and usable destinations.

Do not create misleading navigation links to non-functional modules.

### Global command palette

Design a command palette inspired by Linear and Raycast.

Keyboard shortcut:

- Cmd + K on macOS.
- Ctrl + K on Windows and Linux.

Phase 1 capabilities:

- Navigate to implemented pages.
- Switch organizations.
- Access settings.
- Toggle theme.
- Access user actions.

Future capabilities:

- Search CRM records.
- Create records.
- Execute quick actions.
- Ask AI questions.
- Run workflows.

### Data table design — future phases

Establish reusable table design principles:

- Sticky headers.
- Column resizing.
- Column visibility.
- Sorting.
- Advanced filters.
- Search.
- Row selection.
- Bulk actions.
- Saved views.
- Inline editing.
- Pagination.
- Virtualization when needed.
- Contextual row menus.
- Keyboard navigation.
- Configurable density.

Tables should resemble modern productivity tools rather than legacy enterprise grids.

### Forms

All forms must have:

- Clear labels.
- Appropriate input types.
- Inline validation.
- Helpful error messages.
- Logical grouping.
- Accessible focus behavior.
- Loading states.
- Disabled states.
- Unsaved change protection where appropriate.
- Predictable submission behavior.
- Server-side validation.

Avoid unnecessary modal dialogs.

Use dedicated pages for complex workflows, dialogs for short interactions, and drawers for contextual editing.

### Interaction design

Use subtle animations, generally between 120ms and 220ms.

Animations should improve understanding and perceived responsiveness.

Support reduced-motion preferences.

Implement:

- Skeleton loaders.
- Contextual empty states.
- Inline errors.
- Retry actions.
- Success feedback.
- Optimistic updates only when safe.
- Confirmation dialogs for destructive actions.
- Accessible toast notifications.
- Tooltips for ambiguous icon-only actions.

Do not use fake loading delays.

### Accessibility

Target WCAG 2.2 AA.

Requirements:

- Semantic HTML.
- Accessible labels.
- Keyboard navigation.
- Visible focus indicators.
- Screen reader support.
- Accessible dialogs.
- Correct focus management.
- Appropriate contrast.
- Reduced motion support.
- Accessible form errors.
- No information conveyed through color alone.

### Themes

Implement:

- Light mode.
- Dark mode.
- System preference mode.

Themes must apply consistently to every component.

Prevent theme flashing on initial page load where practical.

Persist user theme preferences.

## 14. Phase 1 screen requirements

Build polished, production-quality screens for the following.

### Authentication screens

- Sign in.
- Sign up.
- Verify email.
- Forgot password.
- Reset password.
- Accept invitation.

Use a premium authentication layout.

The desktop layout may include a restrained branded product panel alongside the authentication form.

Mobile should focus on the form.

Avoid generic stock imagery, fake testimonials, and fabricated company logos.

### Organization onboarding

Design a frictionless onboarding experience.

Suggested flow:

1. Create an account.
2. Verify email.
3. Create a workspace.
4. Enter organization details.
5. Optionally invite team members.
6. Enter the application.

Include progress indication where helpful.

Users should be able to skip optional steps.

### Home page

Create a useful Phase 1 workspace home.

Include:

- Personalized greeting.
- Workspace overview.
- Onboarding checklist.
- Team member summary.
- Recent relevant workspace activity.
- Quick actions.
- Helpful next steps.

Do not display fabricated sales revenue, lead counts, or analytics for modules that are not implemented.

### Settings

Create a premium settings experience with grouped navigation.

Personal settings:

- Profile.
- Account.
- Appearance.
- Security.
- Active sessions.
- Notification preferences.

Organization settings:

- General.
- Members.
- Invitations.
- Teams.
- Roles and permissions.
- Audit logs.

Use clear sections, appropriate page widths, descriptive labels, and consistent save behavior.

### Members management

Implement:

- Member list.
- Search.
- Role display.
- Status display.
- Invite member.
- Change member role.
- Remove member.
- Pending invitations.
- Resend invitation.
- Revoke invitation.

### Teams management

Implement:

- Team list.
- Create team.
- Edit team.
- Delete team.
- Add team members.
- Remove team members.
- Team details.

### Audit logs

Provide an accessible, searchable audit log interface for authorized users.

Display:

- Actor.
- Action.
- Resource.
- Timestamp.
- Relevant non-sensitive metadata.

Include pagination and useful empty states.

## 15. Frontend engineering standards

Use a feature-oriented architecture.

Suggested structure:

```text
src/
├── app/
├── routes/
├── features/
│   ├── auth/
│   ├── onboarding/
│   ├── organizations/
│   ├── members/
│   ├── teams/
│   ├── permissions/
│   └── settings/
├── components/
│   ├── layouts/
│   ├── common/
│   └── navigation/
├── hooks/
├── lib/
├── services/
├── stores/
├── styles/
└── types/
```

Requirements:

- TypeScript strict mode.
- Avoid any types.
- Reusable components.
- Clear separation of server state and client state.
- TanStack Query for API state.
- Zustand only for appropriate client state.
- Route-level code splitting.
- Error boundaries.
- Centralized API client.
- Consistent query key factories.
- Accessible component composition.
- Avoid unnecessary re-renders.
- Avoid premature memoization.
- Avoid oversized components.
- Avoid duplicated business logic.
- Avoid unnecessary useEffect usage.
- No hardcoded API URLs.
- No sensitive secrets in frontend code.

Do not create abstractions solely to satisfy a design pattern.

## 16. Backend engineering standards

Organize NestJS modules by business domain.

Suggested Phase 1 modules:

```text
src/
├── modules/
│   ├── auth/
│   ├── users/
│   ├── organizations/
│   ├── memberships/
│   ├── teams/
│   ├── roles/
│   ├── permissions/
│   ├── invitations/
│   ├── sessions/
│   ├── settings/
│   ├── audit/
│   └── health/
├── common/
│   ├── decorators/
│   ├── guards/
│   ├── filters/
│   ├── interceptors/
│   └── errors/
├── infrastructure/
│   ├── database/
│   ├── cache/
│   ├── mail/
│   └── logging/
└── config/
```

Requirements:

- Thin controllers.
- Business logic in domain services.
- Explicit module boundaries.
- Dependency injection.
- DTO validation.
- Transactional business operations.
- Tenant-aware data access.
- Consistent error handling.
- Testable services.
- Secure configuration validation.
- Avoid circular dependencies.
- Avoid unnecessary generic repositories.
- Avoid leaking Prisma internals into public API contracts.

Use interfaces at meaningful architectural boundaries, particularly for external integrations.

## 17. Security requirements

Follow secure-by-default engineering principles and OWASP guidance.

Implement:

- Authentication security.
- Authorization enforcement.
- Tenant isolation.
- Input validation.
- Output encoding.
- SQL injection prevention.
- XSS prevention.
- CSRF protection.
- Secure headers.
- Rate limiting.
- Session revocation.
- Secrets management.
- Dependency vulnerability checks.
- Audit logging.
- Sensitive data redaction.
- Safe error responses.
- Email invitation abuse prevention.

Never:

- Commit secrets.
- Log passwords.
- Log raw authentication tokens.
- Store plaintext passwords.
- Trust frontend authorization.
- Allow unrestricted CORS in production.
- Expose internal stack traces to users.
- Disable security checks merely to make tests pass.

Document a threat model for Phase 1.

## 18. Performance requirements

Treat performance as a product feature.

Target production web performance:

- LCP at or below 2.5 seconds.
- INP at or below 200ms.
- CLS at or below 0.1.

These are target metrics, not claims of achieved performance.

Requirements:

- Lazy-load appropriate routes.
- Minimize unnecessary JavaScript.
- Optimize fonts.
- Avoid layout shifts.
- Avoid N+1 database queries.
- Use indexed database queries.
- Implement pagination.
- Use caching only when justified.
- Avoid unnecessary API calls.
- Avoid blocking long-running work inside API requests.
- Measure performance before optimizing.

Document benchmark conditions when reporting performance results.

## 19. Complete development roadmap

### Phase 1 — SaaS foundation

Current implementation phase.

Deliver:

- Monorepo setup.
- Frontend application.
- NestJS backend.
- PostgreSQL integration.
- Redis infrastructure.
- Database migrations.
- Authentication.
- Email verification.
- Password recovery.
- Session management.
- Multi-tenant architecture.
- Organization onboarding.
- Organization switching.
- Users and memberships.
- Invitations.
- Team management.
- RBAC.
- Permission enforcement.
- Audit logs.
- Personal settings.
- Organization settings.
- Premium application shell.
- Reusable design system.
- Light and dark themes.
- Command palette.
- Local development infrastructure.
- CI pipeline.
- Automated tests.
- Technical documentation.

### Phase 2 — Core CRM

Deliver:

- Leads.
- Contacts.
- Companies.
- Deals.
- Pipelines.
- Custom pipeline stages.
- Kanban board.
- Activities.
- Tasks.
- Notes.
- Tags.
- Attachments.
- Record ownership.
- Record relationships.
- Custom fields.
- Custom views.
- Global CRM search.
- Advanced data tables.
- Filtering.
- Bulk operations.
- CSV import and export.
- Activity timelines.
- Duplicate management.

### Phase 3 — Sales intelligence, automation and commercialization

Deliver:

- Sales dashboards.
- Reports.
- Revenue analytics.
- Sales forecasting.
- Sales targets.
- Workflow automation engine.
- Visual workflow builder.
- Trigger and action system.
- Scheduled jobs.
- Email integrations.
- Calendar integrations.
- Email templates.
- Webhooks.
- Subscription billing.
- Payment provider integration.
- Plan management.
- Feature entitlements.
- Usage limits.
- Trial management.
- Platform administration.

### Phase 4 — AI-native CRM

Deliver:

- AI lead scoring.
- AI email assistant.
- AI conversation summaries.
- AI meeting intelligence.
- AI sales recommendations.
- Natural language CRM search.
- AI-generated reports.
- Deal risk analysis.
- Intelligent workflow automation.
- Agentic AI architecture.
- MCP server and client integrations where appropriate.
- Controlled AI tool execution.
- Human-in-the-loop approval.
- AI observability.
- AI usage metering.
- Prompt injection defenses.
- Tenant-aware AI retrieval.
- AI evaluation framework.

AI must never bypass normal application authorization.

### Phase 5 — Enterprise and ecosystem

Long-term expansion beyond the initial four-phase roadmap.

Deliver:

- Enterprise SSO.
- SAML.
- SCIM.
- Advanced audit capabilities.
- Custom enterprise roles.
- Advanced security controls.
- Public developer APIs.
- Integration marketplace.
- Custom objects.
- Advanced reporting.
- Customer support modules.
- Marketing automation.
- Localization.
- Regional deployment options.
- Data retention policies.
- Enterprise scalability improvements.

Do not implement Phase 2, 3, 4, or 5 functionality during the current task.

## 20. Phase 1 implementation milestones

Execute Phase 1 incrementally.

### Milestone 1.1 — Repository and infrastructure

- Inspect the existing repository.
- Establish the monorepo.
- Configure pnpm and Turborepo.
- Set up React and NestJS.
- Configure TypeScript.
- Configure linting and formatting.
- Set up PostgreSQL and Redis using Docker Compose.
- Configure environment variables.
- Establish database migrations.
- Create health endpoints.
- Create initial CI workflows.
- Create product and architecture documentation.

### Milestone 1.2 — Design system and application shell

- Establish design tokens.
- Configure typography.
- Implement theme management.
- Create reusable UI primitives.
- Create application shell.
- Implement sidebar.
- Implement page headers.
- Implement command palette.
- Create authentication layouts.
- Create responsive navigation.
- Establish loading, empty, error, and success states.

### Milestone 1.3 — Authentication

- Implement registration.
- Implement login and logout.
- Implement email verification.
- Implement password reset.
- Implement secure sessions.
- Implement protected routes.
- Implement authentication screens.
- Implement session management UI.
- Add authentication tests.

Use a local email testing solution such as Mailpit during development.

### Milestone 1.4 — Multi-tenancy and onboarding

- Implement organizations.
- Implement organization memberships.
- Implement tenant context.
- Implement organization creation.
- Implement organization switching.
- Implement onboarding.
- Implement tenant isolation.
- Add cross-tenant security tests.

### Milestone 1.5 — Roles, permissions and teams

- Implement default roles.
- Implement permission mappings.
- Implement authorization guards.
- Implement member invitations.
- Implement invitation acceptance.
- Implement member management.
- Implement team management.
- Implement permission-aware UI.
- Test privilege escalation and unauthorized operations.

### Milestone 1.6 — Settings and audit logs

- Implement personal settings.
- Implement organization settings.
- Implement user preferences.
- Implement appearance preferences.
- Implement audit logging.
- Implement audit log UI.
- Complete workspace home.
- Complete onboarding checklist.

### Milestone 1.7 — Quality assurance and release readiness

- Run linting.
- Run type checking.
- Run unit tests.
- Run integration tests.
- Run end-to-end tests.
- Validate tenant isolation.
- Validate authorization.
- Review accessibility.
- Review responsive layouts.
- Review light and dark themes.
- Review security.
- Review database migrations.
- Verify clean local setup.
- Verify production builds.
- Update documentation.
- Record known limitations.

## 21. Phase 1 definition of done

Phase 1 is complete only when the following scenarios work end to end:

- A new user can register.
- The user can verify their email.
- The user can sign in securely.
- The user can create an organization.
- The user can complete onboarding.
- The user can invite another user.
- The invited user can accept the invitation.
- The invited user receives the correct permissions.
- An authorized user can create and manage teams.
- Users can belong to multiple organizations.
- Users can switch between organizations.
- Organization data remains isolated.
- Unauthorized users cannot access protected operations.
- Users cannot escalate their privileges.
- The last organization owner cannot be accidentally removed.
- Users can update personal preferences.
- Users can manage active sessions.
- Authorized users can update organization settings.
- Relevant actions generate audit logs.
- Light and dark themes work consistently.
- The application works on desktop, tablet, and mobile.
- The application is keyboard accessible.
- The local environment can be started using documented commands.
- Database migrations work on a clean database.
- Automated tests pass.
- Production builds succeed.
- No known critical security issues remain.

Do not mark a milestone complete merely because its UI exists.

Frontend, backend, database, validation, authorization, error handling, and relevant tests must be integrated.

## 22. AI coding agent operating instructions

Before making changes:

1. Inspect the existing repository and its files.
2. Determine whether the repository is empty or already contains code.
3. Inspect existing package versions and configuration.
4. Preserve existing working functionality.
5. Identify architectural risks and conflicting requirements.
6. Create a concise implementation plan.
7. Document significant assumptions.
8. Ask for clarification only when a decision is genuinely blocking.

Then begin implementation.

Do not stop after generating a plan or explaining what should be built.

### Implementation rules

- Work milestone by milestone.
- Make incremental, reviewable changes.
- Write production-quality code.
- Avoid placeholder implementations.
- Avoid mock APIs for completed features.
- Avoid unnecessary dependencies.
- Avoid overengineering.
- Reuse components and utilities.
- Maintain consistent naming conventions.
- Fix root causes rather than hiding errors.
- Do not silently change the agreed technology stack.
- Do not delete unrelated existing files.
- Do not overwrite user changes.
- Do not run destructive database commands without explicit approval.
- Do not deploy infrastructure or create paid external resources without approval.
- Do not expose secrets.
- Do not claim tests passed unless they were actually executed.

### UI/UX review process

After implementing each major screen:

- Inspect the screen in a running browser when browser tooling is available.
- Capture screenshots at desktop and mobile widths.
- Review typography.
- Review spacing.
- Review alignment.
- Review visual hierarchy.
- Review contrast.
- Review responsiveness.
- Review keyboard navigation.
- Review loading states.
- Review empty states.
- Review error states.
- Review dark mode.
- Fix visual inconsistencies.

Use Playwright for browser-based validation where possible.

If browser validation cannot be performed, explicitly document that limitation.

Do not consider a screen visually complete based solely on reviewing its source code.

## 23. Persistent project context

Create a root AGENTS.md file containing concise, durable instructions for future coding agent sessions.

Maintain the following documents as the project evolves:

- PRODUCT.md — product vision and scope.
- ARCHITECTURE.md — system architecture.
- DESIGN_SYSTEM.md — visual and interaction standards.
- DATABASE.md — data model and tenant isolation.
- SECURITY.md — security architecture and threat model.
- ROADMAP.md — all development phases.
- DEVELOPMENT.md — local setup and engineering workflow.
- PROGRESS.md — current implementation status.
- ADR documents — significant architectural decisions.

PROGRESS.md must include:

- Current phase.
- Current milestone.
- Completed functionality.
- Pending functionality.
- Known issues.
- Technical decisions.
- Test execution results.
- Next recommended action.

Update PROGRESS.md after completing each milestone so another coding agent can continue without losing project context.

## 24. Expected reporting format

After each implementation milestone, provide:

- What was implemented.
- Files created or modified.
- Architectural decisions.
- Database changes.
- Security considerations.
- UI/UX improvements.
- Commands executed.
- Test results.
- Known limitations.
- Instructions to run the application.
- Recommended next milestone.

Be explicit about anything that remains incomplete or unverified.

## 25. Current task

Start implementing Phase 1 only.

First inspect the repository, establish the product documentation, define the architecture, and create the implementation checklist.

Then begin Milestone 1.1.

Continue through the Phase 1 milestones incrementally, validating each milestone before moving forward.

If the full phase cannot be completed in the current execution session, stop at a stable checkpoint and update PROGRESS.md with precise continuation instructions.

Do not begin Phase 2 until Phase 1 has been completed, reviewed, and explicitly approved.

Our goal is to build a secure, scalable, maintainable, commercially viable SaaS CRM with an exceptional user experience and a world-class engineering foundation.

Begin now.
