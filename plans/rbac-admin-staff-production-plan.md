# RBAC admin staff production readiness plan

## Objective

Deliver production grade authentication and authorization with two roles:

- admin
- staff

Admin creates staff accounts and manages role and permission lifecycle.

## Current state summary

- Role is currently modeled as admin or user in the users schema and app logic.
- Session role and permissions are already present in auth callbacks.
- Admin guards exist for users and prompts APIs.
- Middleware performs route level checks but is not driven by a centralized policy map.
- Sidebar rendering is static and not permission filtered.

## Target state

1. Canonical roles are admin and staff everywhere.
2. Centralized policy enforces route and API access by role and feature permission.
3. Admin can create staff via secure onboarding flow.
4. Authentication is hardened with lockout, throttling, secure session semantics, and audit trails.

## Architecture flow

```mermaid
flowchart TD
  A[Admin login] --> B[Admin creates staff account]
  B --> C[Invite or temporary credential issued]
  C --> D[Staff first login]
  D --> E[Forced password reset]
  E --> F[Session claims include role and permissions]
  F --> G[Middleware route gate]
  F --> H[API policy guard]
  G --> I[UI navigation filtered by policy]
  H --> I
```

## Implementation ready checklist

- [ ] Define canonical role vocabulary admin and staff in DB, types, auth claims, API contracts, and UI labels.
- [ ] Create migration to backfill existing role user to staff and enforce role constraint admin staff.
- [ ] Add migration guard rails for production rollout and reversible strategy.
- [ ] Add bootstrap path to create first admin safely in new environments.
- [ ] Centralize authorization policies by feature key and route key.
- [ ] Add helper guards for role checks, permission checks, and session freshness checks.
- [ ] Refactor middleware to use policy map for route level authorization decisions.
- [ ] Enforce API authorization using centralized policy guards across protected route handlers.
- [ ] Keep admin only protections for users and prompts management routes.
- [ ] Add last active admin protection for demote, deactivate, and delete operations.
- [ ] Implement secure staff onboarding flow from admin UI and API.
- [ ] Add forced password reset on first staff login for temporary credentials.
- [ ] Add authentication rate limiting and lockout backoff controls.
- [ ] Harden session and cookie settings for production deployment.
- [ ] Add audit logs for login success failure, role changes, permission changes, and user lifecycle actions.
- [ ] Update sidebar and feature rendering to hide unauthorized modules for staff.
- [ ] Add regression tests for admin and staff journeys and unauthorized attempts.
- [ ] Add operations runbook for admin bootstrap, role migration, and incident recovery.

## Acceptance criteria

- Admin can create, edit, deactivate, and delete staff with policy enforcement.
- Staff cannot access admin only modules or APIs.
- Unauthorized API access returns deterministic 401 or 403 responses.
- Role migration is safe for existing records and does not break login.
- Audit trail exists for all security sensitive actions.

## Rollout order

1. Schema migration and role backfill.
2. Policy layer and server guards.
3. Middleware and API integration.
4. UI permission filtering.
5. Onboarding flow and password reset.
6. Security hardening and audits.
7. Regression validation and release.

