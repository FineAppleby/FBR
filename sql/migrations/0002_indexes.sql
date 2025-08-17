-- Useful indexes
CREATE INDEX IF NOT EXISTS idx_clients_tg ON clients(tg_user_id);
CREATE INDEX IF NOT EXISTS idx_executors_tg ON executors(tg_user_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_client ON requests(client_id);
CREATE INDEX IF NOT EXISTS idx_requests_dedupe ON requests(client_id, dedupe_hash);
CREATE INDEX IF NOT EXISTS idx_matches_request ON request_matches(request_id);
CREATE INDEX IF NOT EXISTS idx_matches_executor ON request_matches(executor_id);


