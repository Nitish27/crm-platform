# Product

## Vision

Build an AI-native customer relationship workspace for SMBs, B2B sales teams, startups, agencies, consultants, and professional service businesses. Customer relationships, sales work, communication, automation, and intelligence should share a coherent, fast interface.

The supplied [master specification](MASTER_SPEC.md) is the product source of truth. Its inspirations are Attio, Linear, Stripe, Pipedrive, Notion, and HubSpot; the product must develop its own identity.

## Current scope

Phase 1 delivers the SaaS foundation: secure identity, organizations, membership, invitations, teams, permission-based access, settings, audit history, and an accessible application shell. Its definition of done is functional integration through the browser, API, and database, with tenant-isolation tests.

Milestone 1.1 establishes the repository and local infrastructure. An initial development status page demonstrates the web/API connection. It is not a customer dashboard or evidence that authentication is implemented.

## Product constraints

- A user can belong to multiple organizations and switch between them.
- Organizations own business records; cross-organization access must fail.
- Every exposed navigation destination must work.
- Never invent sales metrics, leads, testimonials, or organizations to imply completed functionality.
- Permission checks must run on the server; browser checks improve usability.
- Errors, loading, empty states, keyboard access, responsive layouts, and both themes are part of feature acceptance.

## Open decisions

Brand name, domain, remote repository, pricing, payment provider, production hosting, and email provider remain undecided. The names Revora, Relvora, and Veyora were discussed but their desired domains were unavailable. No replacement has been selected or checked.

The complete roadmap is in [ROADMAP.md](ROADMAP.md). Later CRM and AI phases require explicit approval after Phase 1 review.
