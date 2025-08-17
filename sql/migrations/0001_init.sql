-- Schema migrations: initial tables

-- Executors
CREATE TABLE IF NOT EXISTS executors (
  id SERIAL PRIMARY KEY,
  tg_user_id BIGINT UNIQUE NOT NULL,
  name TEXT,
  skills TEXT[] DEFAULT '{}',
  locations TEXT[] DEFAULT '{}',
  is_active BOOLEAN DEFAULT TRUE
);

-- Clients
CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  tg_user_id BIGINT UNIQUE,
  name TEXT,
  phone TEXT,
  notes TEXT
);

-- Requests
CREATE TABLE IF NOT EXISTS requests (
  id SERIAL PRIMARY KEY,
  client_id INT REFERENCES clients(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT,
  budget NUMERIC(14,2),
  currency TEXT DEFAULT 'RUB',
  deadline TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ DEFAULT now(),
  assigned_executor_id INT REFERENCES executors(id) ON DELETE SET NULL,
  hub_topic_id BIGINT,
  dedupe_hash TEXT
);

-- Request messages (log)
CREATE TABLE IF NOT EXISTS request_messages (
  id SERIAL PRIMARY KEY,
  request_id INT REFERENCES requests(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL,
  tg_message_id BIGINT,
  text TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Request matches
CREATE TABLE IF NOT EXISTS request_matches (
  id SERIAL PRIMARY KEY,
  request_id INT REFERENCES requests(id) ON DELETE CASCADE,
  executor_id INT REFERENCES executors(id) ON DELETE CASCADE,
  sent_at TIMESTAMPTZ,
  status TEXT DEFAULT 'sent'
);

-- Attachments
CREATE TABLE IF NOT EXISTS attachments (
  id SERIAL PRIMARY KEY,
  request_id INT REFERENCES requests(id) ON DELETE CASCADE,
  file_id TEXT,
  file_type TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Schema migrations registry
CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ DEFAULT now()
);


