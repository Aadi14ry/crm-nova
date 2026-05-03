# Database Information Section Update Plan

## Scope

Implement updates in the information area of [`/database/[id]/page`](app/database/[id]/page.tsx:147) with per-client-phone persistence in local database.

## Confirmed Functional Requirements

- Show these nine template names in the information section UI:
  - Nepal-police
  - Nepal-Army
  - Sasastra-Police
  - Kharidar
  - Nayab-Suba
  - Airport
  - Teaching
  - Loksewa
  - Bankinformation
- Each name has a 3-dot action menu with Edit.
- Edit opens popup form with Name and Prompt fields plus Cancel and Save.
- Save should persist in database per client phone.
- Replace current key-value style editing with one notepad-like text editor.
- Keep existing Edit and Copy buttons behavior in place.
- Prompt text is hidden from main notepad display.
- Template names remain visible.
- Notepad key/value content equivalent is stored per client phone in database.

## Current Implementation Touchpoints

- Main detail page component and Informations tab rendering:
  - [`DatabaseDetailPage()`](app/database/[id]/page.tsx:147)
  - Informations case in [`renderTabContent()`](app/database/[id]/page.tsx:507)
- Existing status persistence API pattern:
  - [`GET()`](app/api/database/client-status/route.ts:33)
  - [`PATCH()`](app/api/database/client-status/route.ts:59)
- Existing CRM DB utility pattern:
  - [`getDatabaseHeaderStatuses()`](lib/crm/whatsapp-database.ts:193)
  - [`upsertDatabaseHeaderStatuses()`](lib/crm/whatsapp-database.ts:225)
- Existing schema file where related table is defined:
  - [`app/database/database.sql`](app/database/database.sql)

## Data Model Design

### 1) Template metadata per client phone

New table proposal in [`app/database/database.sql`](app/database/database.sql):

- `crm_information_templates`
  - `id TEXT PRIMARY KEY`
  - `phone_e164 TEXT NOT NULL`
  - `slug TEXT NOT NULL`
  - `name TEXT NOT NULL`
  - `prompt TEXT NOT NULL`
  - `sort_order INTEGER NOT NULL DEFAULT 0`
  - `created_by_user_id TEXT`
  - `updated_by_user_id TEXT`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - unique key on `(phone_e164, slug)`

Nine default slugs seeded logically from your list and shown as names in UI.

### 2) Notepad editor content per client phone

- `crm_information_notes`
  - `phone_e164 TEXT PRIMARY KEY`
  - `content TEXT NOT NULL DEFAULT ''`
  - `updated_by_user_id TEXT`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`

## Backend Plan

### Repository additions

Extend [`lib/crm/whatsapp-database.ts`](lib/crm/whatsapp-database.ts) with:

- `getOrCreateInformationTemplatesByPhone()`
- `updateInformationTemplateById()`
- `getInformationNoteByPhone()`
- `upsertInformationNoteByPhone()`

Implementation style mirrors [`upsertDatabaseHeaderStatuses()`](lib/crm/whatsapp-database.ts:225): normalize phone, fetch existing, upsert changes, return normalized payload.

### API routes

Add authenticated database feature routes under [`app/api/database`](app/api/database):

- [`app/api/database/information-templates/route.ts`](app/api/database/information-templates/route.ts)
  - `GET` by `phone`
  - `PATCH` update one template `name` and `prompt`
- [`app/api/database/information-notes/route.ts`](app/api/database/information-notes/route.ts)
  - `GET` by `phone`
  - `PATCH` upsert note content

Both route files use the existing guard pattern from [`requireApiFeature()`](app/api/database/client-status/route.ts:34).

## Frontend Plan for Information Tab

Refactor Informations case in [`renderTabContent()`](app/database/[id]/page.tsx:812):

1. **Template strip with menu**
   - Render 9 visible template name chips in the same position area.
   - Add per-item 3-dot menu.
   - Menu action Edit opens modal.

2. **Edit popup modal**
   - Fields: Name, Prompt.
   - Buttons: Cancel, Save.
   - Save calls templates PATCH API.
   - On success, update local UI state.

3. **Notepad editor replacement**
   - Replace two-column key-value block + [`InfoLine()`](app/database/[id]/page.tsx:1551) editing with a single textarea-like notepad.
   - Keep current top-right Edit and Copy controls from existing section.
   - Edit toggles editable mode for notepad text.
   - Save writes note content through notes PATCH API.
   - Copy copies only the visible notepad content.

4. **Hidden prompt handling**
   - Prompt values live in state and DB only.
   - Do not render prompt body in the notepad area.
   - Keep template names visible.

## State and Interaction Model

- Continue using normalized phone from [`normalizedPhone`](app/database/[id]/page.tsx:149).
- New Information state in [`DatabaseDetailPage()`](app/database/[id]/page.tsx:147):
  - templates list
  - selected template id
  - modal open/close + form state
  - note content + draft content
  - loading and saving flags
- Add load effect on page mount or phone change similar to existing effect patterns around [`loadHeaderStatuses`](app/database/[id]/page.tsx:352).

## Validation and Guardrails

- Reject empty `phone` in APIs.
- Reject blank template `name` or `prompt` on update.
- Keep strict template list count at 9 for first release.
- Preserve other tab behavior and status controls.

## Acceptance Checklist

- 9 template names shown in Information section.
- 3-dot menu opens Edit action per template.
- Edit popup shows Name + Prompt + Cancel + Save.
- Saving template persists and survives refresh for same client phone.
- Notepad editor replaces old key-value grid.
- Edit and Copy buttons still present and functionally preserved.
- Prompt text hidden from main information display.
- Notepad content persists per client phone.

## Implementation Flow

```mermaid
flowchart TD
  A[Open database id page] --> B[Load information templates by phone]
  A --> C[Load information note by phone]
  B --> D[Render 9 template names]
  D --> E[Click three dot menu]
  E --> F[Open edit popup]
  F --> G[Save name and prompt]
  G --> H[PATCH templates API]
  H --> I[Persist in DB and refresh local state]
  C --> J[Render notepad text]
  J --> K[Click edit button]
  K --> L[Edit text and save]
  L --> M[PATCH notes API]
  M --> N[Persist in DB and update view]
```

