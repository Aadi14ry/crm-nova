-- Neon PostgreSQL schema for shared CRM client persistence
-- Purpose: move CRM from frontend in-memory state to shared DB-backed records.

BEGIN;

SET lock_timeout = '5s';
SET statement_timeout = '120s';

CREATE TABLE IF NOT EXISTS crm_clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  gmail TEXT NOT NULL,
  contact_number TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('whatsapp', 'website_chat', 'referral')),
  notes TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  last_updated_at TIMESTAMPTZ NOT NULL,
  service_type TEXT NOT NULL CHECK (
    service_type IN (
      'visa_form',
      'online_registration',
      'documentation_support',
      'embassy_appointment',
      'general_form'
    )
  ),
  service_fee INTEGER NOT NULL CHECK (service_fee >= 0),
  service_work_status TEXT NOT NULL CHECK (service_work_status IN ('pending', 'completed')),
  service_payment_status TEXT NOT NULL CHECK (
    service_payment_status IN ('unpaid', 'half_paid', 'fully_paid')
  ),
  service_paid_amount INTEGER NOT NULL CHECK (service_paid_amount >= 0),
  service_started_at TIMESTAMPTZ NOT NULL,
  service_completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_crm_clients_last_updated
  ON crm_clients (last_updated_at DESC);

CREATE TABLE IF NOT EXISTS crm_client_assets (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES crm_clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  size INTEGER NOT NULL CHECK (size >= 0),
  mime_type TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image', 'document')),
  preview_url TEXT NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_crm_assets_client_uploaded
  ON crm_client_assets (client_id, uploaded_at DESC);

CREATE TABLE IF NOT EXISTS crm_client_timeline (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES crm_clients(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL,
  tone TEXT NOT NULL CHECK (tone IN ('info', 'success', 'warning'))
);

CREATE INDEX IF NOT EXISTS idx_crm_timeline_client_timestamp
  ON crm_client_timeline (client_id, timestamp DESC);

COMMIT;

