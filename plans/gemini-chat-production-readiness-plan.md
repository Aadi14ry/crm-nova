# Gemini chat production readiness plan for NovaAxis AI

## 1. Goal

Upgrade the existing Gemini chat experience into a production-grade, web-based AI assistant that behaves like a modern assistant product while remaining focused on chat only.

Primary outcomes:

- Advanced assistant UX similar to Gemini or ChatGPT
- In-chat multimodal uploads with immediate understanding
- Reliable CRM domain intelligence for conceptual and professional CRM questions
- Strong contextual memory across ongoing conversations
- Real-time dynamic responses with polished UI and UX
- Scalable and reliable architecture for production deployment

Mandatory behavior:

- If the user asks name-related prompts such as what is your name, the assistant must answer exactly:
  - `My name is NovaAxis AI.`

## 2. Scope and boundaries

In scope:

- Chat assistant frontend and backend
- Conversation memory and context quality
- File upload and multimodal message handling
- CRM conceptual knowledge capabilities
- Production hardening for reliability, security, and scale

Out of scope for this phase:

- CRM system integration to real records
- Background extraction pipelines and long-running async jobs
- Non-chat products and modules outside AI assistant runtime

## 3. Current-state review and weaknesses

### 3.1 Existing implementation map

- Chat UI is implemented in [`GeminiWorkspace`](../app/components/gemini-workspace.tsx:111).
- Main generation route is [`POST`](../app/api/ai/chat/route.ts:16) in [`/api/ai/chat`](../app/api/ai/chat/route.ts).
- Conversation endpoints exist in [`/api/ai/conversations`](../app/api/ai/conversations/route.ts) and nested handlers.
- Provider adapter exists in [`generateGeminiText`](../lib/ai/gemini.ts:50).
- Persistence is in [`lib/ai/repository.ts`](../lib/ai/repository.ts:1).
- Workspace mode is shared by default via [`workspaceKey: 'shared'`](../app/api/ai/chat/route.ts:49).

### 3.2 Detailed weaknesses and limitations

| Area | Observed today | Weakness | Impact |
|---|---|---|---|
| Chat UX | Text composer only in [`input`](../app/components/gemini-workspace.tsx:776) | No file upload, no attachment previews, no drag drop | Cannot match Gemini-like multimodal experience |
| Response UX | Loading placeholder in [`Generating response...`](../app/components/gemini-workspace.tsx:333) | Non-streaming response pattern | Slower perceived speed and weaker interaction quality |
| Message features | Copy action only in [`handleCopyMessage`](../app/components/gemini-workspace.tsx:393) | No regenerate, edit resend, stop, retry per turn, markdown rendering | Low productivity and weak assistant ergonomics |
| Context memory | History slice in [`slice(-20)`](../app/api/ai/chat/route.ts:78) | No summarization memory, no semantic memory, no entity memory | Context quality degrades in long chats |
| Persona control | Optional system prompt in [`GEMINI_SYSTEM_PROMPT`](../lib/ai/env.ts:82) | No hard server-side response rule for name behavior | Cannot guarantee required deterministic answer |
| Multimodal provider payload | Text-only parts in [`parts: [{ text: ... }]`](../lib/ai/gemini.ts:59) | No image or file parts passed to Gemini | Upload understanding is impossible in current path |
| Conversation tenancy | Shared mode in [`workspaceKey: 'shared'`](../app/api/ai/conversations/route.ts:44) | Privacy and isolation risk across users | Unsafe for production multi-user usage |
| Validation | Basic manual checks in [`POST`](../app/api/ai/chat/route.ts:16) | No schema-based validation and strict contracts | Fragile request handling and edge-case bugs |
| Reliability | Single fetch call in [`fetch`](../lib/ai/gemini.ts:93) | No retry policy, circuit logic, graceful provider fallback | Increased user-facing failures |
| Security controls | Feature check in [`requireApiFeature`](../lib/users/api-session.ts:31) | No per-user rate limiting, no abuse controls, no upload malware posture | Abuse and operational risk |
| Data model | Conversations and messages only in [`ai_chat_conversations`](../lib/ai/repository.ts:21) and [`ai_chat_messages`](../lib/ai/repository.ts:58) | No attachment entities, memory summaries, or retrieval index metadata | Blocks multimodal and high-quality memory |
| Observability | No structured telemetry around generation path | Missing request traces, latency SLI, error taxonomy, quality metrics | Hard to operate and tune in production |
| UX scalability | List and load patterns with fixed limits in [`limit=200`](../app/components/gemini-workspace.tsx:127) and [`limit=300`](../app/components/gemini-workspace.tsx:156) | No pagination and no lazy loading strategy | Performance issues as usage grows |

### 3.3 Key remediation priorities

Priority 1:

- Add streaming generation end-to-end
- Add multimodal file upload and immediate understanding
- Enforce strict tenant isolation and per-user memory boundaries
- Implement deterministic name-rule guard

Priority 2:

- Add structured memory layers and context selection strategy
- Add CRM domain knowledge retrieval and response policy
- Harden validation, rate limiting, and error handling

Priority 3:

- Add advanced UX controls and message ergonomics
- Add observability dashboards, quality tests, and release gates

## 4. CRM deep analysis for assistant intelligence

No CRM integration is required now, but the assistant must correctly explain CRM concepts and workflows.

### 4.1 CRM purpose

CRM is a business system to manage the full customer lifecycle:

- Acquire and qualify prospects
- Convert opportunities to customers
- Deliver service and support interactions
- Retain and expand customer value

### 4.2 Core CRM capability groups

- Lead and contact management
- Account and organization records
- Opportunity pipeline and stage tracking
- Task and activity tracking
- Communication timeline across channels
- Sales forecasting and performance reporting
- Customer support case handling
- Renewal and retention workflows

### 4.3 Canonical CRM workflow

```mermaid
flowchart TD
  A[Lead captured] --> B[Lead qualification]
  B --> C[Owner assignment]
  C --> D[Follow up activities]
  D --> E[Opportunity progression]
  E --> F[Won or lost outcome]
  F --> G[Onboarding and fulfillment]
  G --> H[Support and retention]
  H --> I[Upsell or renewal]
```

### 4.4 Assistant competency requirements for CRM questions

The assistant should reliably answer:

- CRM definition, purpose, and differences from ERP and marketing automation
- Lead lifecycle and stage definitions
- Example sales pipelines and process templates
- Contact and account data structures
- Common CRM KPIs and operational metrics
- Role-based CRM usage for sales, support, and management
- Implementation best practices and common failure patterns

### 4.5 Quality guardrails for CRM answers

- Prefer structured responses with sections and examples
- Distinguish general best practice from company-specific policy
- State assumptions clearly when user context is missing
- Avoid fabricated product-specific features without source context

## 5. Target production architecture

### 5.1 End-to-end runtime flow

```mermaid
flowchart LR
  U[User message with optional files] --> C[Chat composer and upload manager]
  C --> R[Chat stream API route]
  R --> V[Validation and policy guard]
  V --> M[Context builder and memory selector]
  M --> K[CRM knowledge retrieval]
  K --> G[Gemini stream generation]
  G --> S[Token streaming to UI]
  G --> P[Persist messages files memory telemetry]
```

### 5.2 Frontend target capabilities

- Streaming assistant output with incremental token rendering
- Multimodal composer with:
  - file picker
  - drag and drop
  - attachment chips
  - per-file validation and error feedback
- Message actions:
  - regenerate
  - copy
  - retry failed turn
  - stop generation
- Rich rendering:
  - markdown
  - code blocks
  - links
  - list formatting
- Conversation management:
  - create rename delete
  - search
  - pagination or infinite scroll

### 5.3 Backend target capabilities

- Streaming API route for generation
- Attachment-aware request contract
- Strict input validation with schema layer
- Context assembly pipeline that merges:
  - recent dialogue
  - rolling conversation summary
  - CRM knowledge snippets
  - extracted text from uploaded files
- Deterministic persona interceptor:
  - if prompt intent is assistant name request then return exact fixed response
- Robust operational controls:
  - rate limiting
  - timeout budgets
  - retry strategy
  - structured errors

### 5.4 File upload and immediate understanding plan

Supported v1 files:

- Images: png jpg jpeg webp
- Documents: pdf docx txt

Handling strategy:

1. Validate mime type and size before upload
2. Persist file object and metadata
3. Extract text immediately for pdf docx txt within request lifecycle
4. Pass image file references or inline parts to Gemini multimodal payload
5. Attach extracted snippets to context with token budget controls
6. Store attachment references linked to the message

Strict controls:

- Max count per message
- Max file size per type
- Max aggregate payload per request
- Safe filename normalization and content-type enforcement

### 5.5 Memory architecture plan

Memory layers:

- Short-term memory: recent turns and current attachments
- Mid-term memory: rolling summary updated after each exchange
- Long-term conversation memory: key facts and user preferences scoped to conversation

Memory rules:

- Conversation-scoped by default
- User-scoped only when identity isolation is guaranteed
- Summaries refreshed incrementally to stay token efficient

### 5.6 Data model extensions

Add new entities:

- `ai_chat_attachments`
- `ai_chat_memory_summaries`
- `ai_chat_request_logs`

Design notes:

- Keep soft-delete semantics consistent with existing chat tables
- Index by conversation id and created at
- Store extraction metadata and validation outcomes

### 5.7 CRM knowledge strategy without CRM integration

Use a curated knowledge pack of CRM concepts and workflows in application-controlled content.

Retrieval approach:

- Build indexed domain snippets from curated markdown knowledge sources
- Retrieve top relevant snippets per user query
- Inject as grounded context with source tags

This enables reliable CRM conceptual answers without connecting to live CRM records.

## 6. Product behavior specification

### 6.1 Assistant identity and persona

- Assistant name displayed in UI: NovaAxis AI
- Deterministic name response requirement:
  - User asks what is your name
  - Assistant must return exactly `My name is NovaAxis AI.`

Implementation approach:

- Server-side intent guard before model call
- Reinforcement in system prompt policy
- Post-generation validator for critical identity responses

### 6.2 UX and interaction quality requirements

- Response starts streaming quickly
- Input remains responsive during generation
- Upload errors are precise and recoverable
- Failed turns can be retried without losing context
- Mobile and desktop layouts remain stable and accessible

### 6.3 Reliability and production requirements

- Deterministic error envelope for API failures
- Retry policy for transient provider issues
- Session-aware authorization for all assistant endpoints
- Metrics for latency, failure rate, token usage, and upload failures
- Audit-ready logs for admin troubleshooting

## 7. Implementation checklist for code mode handoff

- [ ] Build streaming chat route and update frontend renderer to consume streamed tokens.
- [ ] Introduce multimodal upload UI with drag drop, file chips, and strict validations.
- [ ] Add server-side file intake and immediate text extraction for pdf docx txt.
- [ ] Extend Gemini adapter for multimodal request parts and robust error handling.
- [ ] Add attachment and memory summary tables with repository methods.
- [ ] Replace shared conversation mode with authenticated user isolation for assistant data.
- [ ] Implement deterministic name intent guard that returns exact required identity string.
- [ ] Add CRM knowledge pack retrieval flow for grounded conceptual answers.
- [ ] Add rate limiting, schema validation, and request-level safety policies.
- [ ] Add retry stop regenerate message controls in the UI.
- [ ] Add observability instrumentation and production diagnostics endpoints.
- [ ] Add unit integration and E2E tests for chat, uploads, memory, and persona rules.

## 8. Acceptance criteria

- Chat interface supports production-grade assistant behavior with streaming output.
- User can upload supported files and receive file-aware answers in the same turn.
- Assistant maintains coherent context over extended multi-turn interactions.
- CRM conceptual Q and A is reliable and grounded to curated domain knowledge.
- Name query behavior is deterministic and always returns exact required response.
- Conversation data is isolated per authenticated user.
- System exposes operational telemetry needed for production support.

## 9. Risks and mitigation

- Large files exceed request budget
  - Mitigation: strict limits, truncation policies, and clear user feedback
- Hallucinated CRM answers
  - Mitigation: retrieval grounding and answer policy templates
- Provider instability
  - Mitigation: retries, timeout budgets, graceful fallback errors
- Data leakage across users
  - Mitigation: owner-based query filters and policy enforcement
- Performance degradation with growth
  - Mitigation: pagination, indexes, and query optimization

## 10. Handoff summary

This plan converts the current chat prototype into a production-ready NovaAxis AI assistant with multimodal capabilities, reliable CRM conceptual intelligence, contextual memory, and operational hardening, while keeping this phase focused strictly on chat assistant functionality.

