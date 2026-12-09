# ADR 0002: Application shell and appearance preferences

Date: 2026-11-26. Status: accepted within the authorized milestone 1.2.

## Decision

Keep the React/Vite application and its existing visual direction. Extract a reusable shell and add `@crm/ui` with real shared consumers, locally owned shadcn-style source components, Radix accessibility primitives, and the existing dual-format tsup package pattern. Keep app features in kebab-case feature folders and TanStack Router/Query in their current roles.

Use self-hosted Geist variable fonts. Use Zustand for lightweight visual preferences and shell state. Store only a validated, versioned theme choice and sidebar-collapse boolean under `crm:appearance` in browser storage. These preferences are device-local until a future account preference integration explicitly reconciles them.

Resolve light/dark/system before the application module starts, then track system preference and storage events. Storage failure must not break rendering or prevent session-only appearance changes. Never store session tokens or organization/customer data here.

Use Radix portal-based dialogs/sheets for modal behavior and cmdk for command selection. Test focus trapping, Escape, restoration, mobile interaction, and nested-modal avoidance. Commands only navigate real destinations or perform implemented appearance actions.

## Scope

Overview diagnostics, Appearance, and a component guide are usable routes. The authentication layout is a reusable visual component demonstrated in the guide; there is no sign-in form, authentication route, fake account, fabricated organization, or CRM navigation. Workspace switching, identity menus, notification actions, and permission-aware tenant navigation follow their real backend milestones.

## Alternatives

Adopting a new framework or generic admin template would discard the established foundation. A hand-built modal/combobox would require recreating accessibility behavior already supplied by Radix/cmdk. Server-backed visual preferences would pull authentication/tenancy into the current milestone. The selected approach keeps the milestone focused while leaving those future integrations explicit.
