# Database Information Extract via Gemini Implementation Plan

## Objective

Implement extraction for [`/database/[id]/page`](app/database/[id]/page.tsx:187) Information section so that:

- each template tab such as Nepal-police and Nepal-Army uses its own prompt as instruction
- extraction writes only to that template own notepad
- Gemini always extracts from that WhatsApp user conversation plus images on every extract click
- existing Information UI layout and visual design remain unchanged

## Confirmed Product Rules

Based on your confirmation:

1. Use inbound plus outbound chats as source
2. Replace note content on each extract
3. Missing values must be `Not found`
4. Template prompt is required before extract
5. UI design in Information tab must not be affected

## Baseline in Code

- Information tab renderer: [`case 'informations'`](app/database/[id]/page.tsx:1152)
- Extract icon button currently no-op: [`onClick`](app/database/[id]/page.tsx:1224)
- Template store and prompt fields: [`crm_information_templates`](lib/whatsapp/db.ts:112)
- Note store by phone and template: [`crm_information_notes`](lib/whatsapp/db.ts:129)
- Template APIs: [`app/api/database/information-templates/route.ts`](app/api/database/information-templates/route.ts)
- Notes APIs: [`app/api/database/information-notes/route.ts`](app/api/database/information-notes/route.ts)
- WhatsApp conversation messages API: [`app/api/whatsapp/conversations/[id]/messages/route.ts`](app/api/whatsapp/conversations/[id]/messages/route.ts:10)
- Gemini client: [`generateGeminiText()`](lib/ai/gemini.ts:110)

## Architecture and File Placement

All extraction-specific backend logic will be isolated under extract-gemini naming as requested.

### New files

- `app/api/database/extract-gemini/route.ts`
- `lib/crm/extract-gemini-service.ts`
- `lib/crm/extract-gemini-repository.ts`
- `lib/crm/extract-gemini-types.ts`

### Existing files to update

- [`app/database/[id]/page.tsx`](app/database/[id]/page.tsx:1152) for button wiring and local extraction state

No UI structure or style classes will be changed except minimal state feedback text.

## Detailed Functional Design

### A. Per-template extraction lifecycle

When extract icon is clicked in Information section:

1. Read current active template id
2. Load that template prompt
3. Validate prompt is non-empty
4. Build extraction context from current conversation messages and images
5. Call Gemini with strict prompt contract
6. Save result in the active template note only
7. Update notepad immediately with saved content

This preserves the existing model where the visible notepad is for the selected tab, while behavior remains template-isolated.

### B. Prompt contract to Gemini

Final AI prompt sections:

- system reliability rule
- template prompt block from user template
- instruction that this template prompt is authoritative
- conversation block from inbound plus outbound chats
- image evidence block from message media entries
- strict output format rules

Strict output rules:

- key-value lines only
- one field per line
- unknown fields as `Not found`
- do not invent values
- no extra markdown wrappers unless template explicitly requires

### C. Data sources for every run

For each click, refresh context from current data:

- text from conversation messages returned by [`getMessagesByConversation()`](lib/whatsapp/repository.ts:475)
- image URLs and metadata exposed by stored message mapping in [`toStoredMessage()`](lib/whatsapp/repository.ts:175)

This guarantees extraction always uses latest chats and images.

### D. Save behavior

- always replace active template note content
- use existing writer [`upsertDatabaseInformationNote()`](lib/crm/whatsapp-database.ts:727)

## API Specification

### Endpoint

- `POST /api/database/extract-gemini`

### Guard

- use database feature auth via [`requireApiFeature()`](lib/users/api-session.ts:31)

### Request payload

- `phone` string
- `conversationId` string
- `templateId` string

### Response payload

- `note` saved note object
- `extracted` saved content
- `meta` model plus extraction summary

### Error handling

- `400` missing phone conversationId templateId or empty template prompt
- `403` forbidden
- `404` missing template or missing conversation
- `502` Gemini provider error
- `500` internal error

## UI Plan with No Design Impact

In [`app/database/[id]/page.tsx`](app/database/[id]/page.tsx:1219):

- keep same container layout
- keep same button positions and classes
- keep same textarea and notepad sizing

Add only behavior states:

- `isExtracting`
- `extractError`
- `extractNotice`

Behavior changes only:

- extract button triggers API
- extract button disabled during run
- small text notice under editor controls for status

No redesign and no class churn outside essential state handling.

## Security and Reliability

- no API key exposure client-side
- server-side Gemini call only
- sanitize and bound prompt context length
- mask sensitive identifiers in server logs when possible
- return stable and user-safe errors

## Testing Checklist

### Per-template isolation

- extract on Nepal-police updates Nepal-police note only
- switching template and extracting updates that template only

### Prompt authority

- empty prompt blocks extraction
- changed prompt immediately affects next extraction result

### Data grounding

- extraction includes evidence from both inbound and outbound chat content
- extraction reflects available image context
- missing data lines show `Not found`

### UI stability

- Information section layout remains pixel-consistent
- edit and copy buttons continue working exactly as before

## Delivery Steps

1. Create extract-gemini types and repository helpers
2. Implement extraction service with context assembly and Gemini call
3. Add new route `POST /api/database/extract-gemini`
4. Wire extract icon in Information section to route
5. Add extraction runtime states and notices without design edits
6. Verify template-isolated save and output quality
7. Run final regression for Information tab interactions

## Mermaid Flow

```mermaid
flowchart TD
  A[Click extract on active template] --> B[POST extract-gemini]
  B --> C[Validate auth and inputs]
  C --> D[Load active template prompt]
  D --> E[Load conversation texts and images]
  E --> F[Build strict prompt contract]
  F --> G[Gemini generates key value lines]
  G --> H[Replace note for phone and template]
  H --> I[Refresh active notepad content]
```

