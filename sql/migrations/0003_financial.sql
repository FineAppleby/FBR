-- Financial operations schema

-- Detailed payment attributes for a request (1:1)
CREATE TABLE IF NOT EXISTS payment_details (
  request_id INT PRIMARY KEY REFERENCES requests(id) ON DELETE CASCADE,
  amount NUMERIC(18,2),
  source_currency TEXT,          -- ISO 4217, e.g. RUB
  target_currency TEXT,          -- ISO 4217, e.g. USD
  origin_country TEXT,           -- ISO 3166-1 alpha-2, e.g. RU
  destination_country TEXT,      -- ISO 3166-1 alpha-2, e.g. US
  sender_name TEXT,
  sender_country TEXT,
  beneficiary_name TEXT,
  beneficiary_bank_name TEXT,
  beneficiary_bank_country TEXT,
  beneficiary_account_iban TEXT,
  beneficiary_bank_swift TEXT,
  purpose TEXT,
  compliance_level TEXT,         -- low|medium|high
  risk_score NUMERIC(5,2),
  required_docs TEXT[] DEFAULT '{}',
  additional_data JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Offers/quotes from agents for a request (N:1)
CREATE TABLE IF NOT EXISTS agent_offers (
  id SERIAL PRIMARY KEY,
  request_id INT REFERENCES requests(id) ON DELETE CASCADE,
  executor_id INT REFERENCES executors(id) ON DELETE CASCADE,
  quote_rate NUMERIC(18,6),      -- FX rate if applicable
  fee_amount NUMERIC(18,2),
  fee_currency TEXT,
  settlement_eta_days INT,
  notes TEXT,
  status TEXT DEFAULT 'submitted',  -- submitted|accepted|rejected
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (request_id, executor_id)
);

-- Payments created when offer accepted or direct take
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  request_id INT REFERENCES requests(id) ON DELETE CASCADE,
  executor_id INT REFERENCES executors(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'initiated', -- initiated|pre_funding|funded|in_settlement|settled|failed|cancelled
  amount_source NUMERIC(18,2),
  amount_target NUMERIC(18,2),
  source_currency TEXT,
  target_currency TEXT,
  applied_rate NUMERIC(18,6),
  fee_amount NUMERIC(18,2),
  fee_currency TEXT,
  external_reference TEXT,
  provider TEXT,
  initiated_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ,
  failure_reason TEXT
);

-- Ledger entries for accounting/audit
CREATE TABLE IF NOT EXISTS ledger_entries (
  id SERIAL PRIMARY KEY,
  payment_id INT REFERENCES payments(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL,      -- debit|credit
  account_code TEXT NOT NULL,    -- e.g. CASH, FEES, FX_PNL
  currency TEXT NOT NULL,
  amount NUMERIC(18,2) NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Moderation trail for requests
CREATE TABLE IF NOT EXISTS request_moderations (
  id SERIAL PRIMARY KEY,
  request_id INT REFERENCES requests(id) ON DELETE CASCADE,
  action TEXT NOT NULL,          -- approve|reject|hold|release
  note TEXT,
  actor TEXT,                    -- operator identifier
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Generic audit log
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id INT NOT NULL,
  event_type TEXT NOT NULL,
  data JSONB DEFAULT '{}'::jsonb,
  created_by_role TEXT,          -- client|executor|operator|system
  created_by_tg_user_id BIGINT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_agent_offers_request ON agent_offers(request_id);
CREATE INDEX IF NOT EXISTS idx_agent_offers_executor ON agent_offers(executor_id);
CREATE INDEX IF NOT EXISTS idx_payments_request ON payments(request_id);
CREATE INDEX IF NOT EXISTS idx_payments_executor ON payments(executor_id);
CREATE INDEX IF NOT EXISTS idx_ledger_payment ON ledger_entries(payment_id);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);


