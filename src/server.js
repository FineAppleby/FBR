import express from 'express';
import morgan from 'morgan';
import cors from 'cors';
import 'dotenv/config';
import { db } from './db/pool.js';
import { events, auditLog } from './core/audit.js';

const app = express();
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

app.get('/health', async (_req, res) => {
  let dbOk = false;
  try {
    await db.query('SELECT 1');
    dbOk = true;
  } catch {}
  res.json({ ok: true, service: 'FBR', db: dbOk, ts: new Date().toISOString() });
});

// Minimal read-only endpoints for local debugging
app.get('/api/requests', async (_req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT id, title, category, status, created_at FROM requests ORDER BY id DESC LIMIT 20`
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Create new request
app.post('/api/requests', async (req, res) => {
  try {
    const { client_id, category, currency, amount, description } = req.body;
    
    // Validate required fields
    if (!client_id || !category || !description) {
      return res.status(400).json({ error: 'Missing required fields: client_id, category, description' });
    }

    // Create client if not exists
    let clientResult = await db.query('SELECT id FROM clients WHERE tg_user_id = $1', [parseInt(client_id)]);
    if (!clientResult.rows.length) {
      clientResult = await db.query(
        'INSERT INTO clients (tg_user_id, name) VALUES ($1, $2) RETURNING id',
        [parseInt(client_id), `Client_${client_id}`]
      );
    }
    const clientId = clientResult.rows[0].id;

    // Create request
    const { rows } = await db.query(
      `INSERT INTO requests (client_id, title, category, status, currency, budget, description, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now()) RETURNING id, title, category, status, created_at`,
      [clientId, description.substring(0, 100), category, 'new', currency || null, amount || null, description]
    );

    // Log audit event
    await auditLog({
      entityType: 'request',
      entityId: rows[0].id,
      eventType: 'request_created',
      data: { request_id: rows[0].id, client_id: clientId, category }
    });

    res.status(201).json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/requests/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id' });
  try {
    const { rows: reqRows } = await db.query(
      `SELECT r.*, c.name AS client_name, e.name AS executor_name
       FROM requests r
       LEFT JOIN clients c ON c.id = r.client_id
       LEFT JOIN executors e ON e.id = r.assigned_executor_id
       WHERE r.id = $1`,
      [id]
    );
    if (!reqRows.length) return res.status(404).json({ error: 'not found' });

    const { rows: msgRows } = await db.query(
      `SELECT id, sender_role, tg_message_id, text, created_at
       FROM request_messages WHERE request_id = $1 ORDER BY id ASC`,
      [id]
    );
    const { rows: attRows } = await db.query(
      `SELECT id, file_id, file_type, created_at
       FROM attachments WHERE request_id = $1 ORDER BY id ASC`,
      [id]
    );
    res.json({ request: reqRows[0], messages: msgRows, attachments: attRows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Financial: offers
app.get('/api/requests/:id/offers', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id' });
  try {
    const { rows } = await db.query(
      `SELECT o.*, e.name AS executor_name FROM agent_offers o
       JOIN executors e ON e.id = o.executor_id
       WHERE o.request_id = $1 ORDER BY o.created_at DESC`,
      [id]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/requests/:id/payment', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id' });
  try {
    const { rows } = await db.query(
      `SELECT * FROM payments WHERE request_id = $1 ORDER BY id DESC LIMIT 1`,
      [id]
    );
    res.json(rows[0] || null);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Upsert payment details
app.put('/api/requests/:id/payment-details', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id' });
  const d = req.body || {};
  try {
    const fields = [
      'amount','source_currency','target_currency','origin_country','destination_country','sender_name','sender_country',
      'beneficiary_name','beneficiary_bank_name','beneficiary_bank_country','beneficiary_account_iban','beneficiary_bank_swift',
      'purpose','compliance_level','risk_score','required_docs','additional_data'
    ];
    const values = fields.map((k) => d[k] ?? null);
    const { rows } = await db.query(
      `INSERT INTO payment_details (
        request_id, amount, source_currency, target_currency, origin_country, destination_country, sender_name, sender_country,
        beneficiary_name, beneficiary_bank_name, beneficiary_bank_country, beneficiary_account_iban, beneficiary_bank_swift,
        purpose, compliance_level, risk_score, required_docs, additional_data, updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18, now()
      )
      ON CONFLICT (request_id) DO UPDATE SET
        amount=EXCLUDED.amount,
        source_currency=EXCLUDED.source_currency,
        target_currency=EXCLUDED.target_currency,
        origin_country=EXCLUDED.origin_country,
        destination_country=EXCLUDED.destination_country,
        sender_name=EXCLUDED.sender_name,
        sender_country=EXCLUDED.sender_country,
        beneficiary_name=EXCLUDED.beneficiary_name,
        beneficiary_bank_name=EXCLUDED.beneficiary_bank_name,
        beneficiary_bank_country=EXCLUDED.beneficiary_bank_country,
        beneficiary_account_iban=EXCLUDED.beneficiary_account_iban,
        beneficiary_bank_swift=EXCLUDED.beneficiary_bank_swift,
        purpose=EXCLUDED.purpose,
        compliance_level=EXCLUDED.compliance_level,
        risk_score=EXCLUDED.risk_score,
        required_docs=EXCLUDED.required_docs,
        additional_data=EXCLUDED.additional_data,
        updated_at=now()
      RETURNING *`,
      [id, ...values]
    );
    await auditLog({ entityType: 'request', entityId: id, eventType: 'payment_details_upsert', data: rows[0], createdByRole: 'operator' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Accept/reject offers
app.post('/api/offers/:offerId/accept', async (req, res) => {
  const offerId = Number(req.params.offerId);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const offer = await client.query(`SELECT * FROM agent_offers WHERE id=$1 FOR UPDATE`, [offerId]);
    if (!offer.rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'offer not found' });
    }
    const row = offer.rows[0];
    await client.query(`UPDATE agent_offers SET status='accepted' WHERE id=$1`, [offerId]);
    await client.query(`UPDATE agent_offers SET status='rejected' WHERE request_id=$1 AND id<>$2`, [row.request_id, offerId]);
    // Update request
    await client.query(
      `UPDATE requests SET status='assigned', assigned_executor_id=$1 WHERE id=$2 AND assigned_executor_id IS NULL`,
      [row.executor_id, row.request_id]
    );
    // Create payment
    const pd = await client.query(`SELECT * FROM payment_details WHERE request_id=$1`, [row.request_id]);
    const amountSource = pd.rowCount ? pd.rows[0].amount : null;
    const sourceCurrency = pd.rowCount ? pd.rows[0].source_currency : null;
    const targetCurrency = pd.rowCount ? pd.rows[0].target_currency : null;
    const amountTarget = amountSource && row.quote_rate ? Number(amountSource) * Number(row.quote_rate) : null;
    const pay = await client.query(
      `INSERT INTO payments (request_id, executor_id, status, amount_source, amount_target, source_currency, target_currency, applied_rate, fee_amount, fee_currency, provider)
       VALUES ($1,$2,'initiated',$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [row.request_id, row.executor_id, amountSource, amountTarget, sourceCurrency, targetCurrency, row.quote_rate, row.fee_amount, row.fee_currency || 'RUB', 'AGENT']
    );
    await client.query('COMMIT');
    await auditLog({ entityType: 'offer', entityId: offerId, eventType: 'accepted', data: row, createdByRole: 'operator' });
    await auditLog({ entityType: 'payment', entityId: pay.rows[0].id, eventType: 'created_from_offer', data: pay.rows[0], createdByRole: 'operator' });
    res.json({ ok: true, payment: pay.rows[0] });
  } catch (e) {
    await db.query('ROLLBACK');
    res.status(500).json({ error: e.message });
  } finally {
    client.release();
  }
});

app.post('/api/offers/:offerId/reject', async (req, res) => {
  const offerId = Number(req.params.offerId);
  try {
    const { rowCount } = await db.query(`UPDATE agent_offers SET status='rejected' WHERE id=$1`, [offerId]);
    if (!rowCount) return res.status(404).json({ error: 'not found' });
    await auditLog({ entityType: 'offer', entityId: offerId, eventType: 'rejected', createdByRole: 'operator' });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Aggregated request view
app.get('/api/requests/:id/full', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'bad id' });
  try {
    const { rows: reqRows } = await db.query(
      `SELECT r.*, c.name AS client_name, e.name AS executor_name
       FROM requests r
       LEFT JOIN clients c ON c.id = r.client_id
       LEFT JOIN executors e ON e.id = r.assigned_executor_id
       WHERE r.id = $1`,
      [id]
    );
    if (!reqRows.length) return res.status(404).json({ error: 'not found' });
    const [msgs, atts, offers, payment, pdet, mods] = await Promise.all([
      db.query(`SELECT id, sender_role, text, created_at FROM request_messages WHERE request_id=$1 ORDER BY id ASC`, [id]),
      db.query(`SELECT id, file_id, file_type, created_at FROM attachments WHERE request_id=$1 ORDER BY id ASC`, [id]),
      db.query(`SELECT o.*, e.name AS executor_name FROM agent_offers o JOIN executors e ON e.id = o.executor_id WHERE o.request_id=$1 ORDER BY o.created_at DESC`, [id]),
      db.query(`SELECT * FROM payments WHERE request_id=$1 ORDER BY id DESC LIMIT 1`, [id]),
      db.query(`SELECT * FROM payment_details WHERE request_id=$1`, [id]),
      db.query(`SELECT * FROM request_moderations WHERE request_id=$1 ORDER BY id DESC`, [id])
    ]);
    res.json({
      request: reqRows[0],
      messages: msgs.rows,
      attachments: atts.rows,
      offers: offers.rows,
      payment: payment.rows[0] || null,
      payment_details: pdet.rows[0] || null,
      moderations: mods.rows
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// List audit logs
app.get('/api/audit', async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 100, 1000);
  try {
    const { rows } = await db.query(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT $1`, [limit]);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
// Moderation actions
app.post('/api/requests/:id/moderate', async (req, res) => {
  const id = Number(req.params.id);
  const { action, note, actor } = req.body || {};
  if (!['approve', 'reject', 'hold', 'release'].includes(action)) return res.status(400).json({ error: 'bad action' });
  try {
    await db.query(
      `INSERT INTO request_moderations (request_id, action, note, actor) VALUES ($1,$2,$3,$4)`,
      [id, action, note ?? null, actor ?? 'operator']
    );
    await auditLog({ entityType: 'request', entityId: id, eventType: `moderation_${action}`, data: { note, actor }, createdByRole: 'operator' });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Create payment from accepted offer or direct
app.post('/api/requests/:id/payments', async (req, res) => {
  const id = Number(req.params.id);
  const { executorId, appliedRate, feeAmount, feeCurrency, provider, amountSource, amountTarget } = req.body || {};
  try {
    const { rows } = await db.query(
      `INSERT INTO payments (request_id, executor_id, applied_rate, fee_amount, fee_currency, provider, amount_source, amount_target)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [id, executorId ?? null, appliedRate ?? null, feeAmount ?? null, feeCurrency ?? null, provider ?? null, amountSource ?? null, amountTarget ?? null]
    );
    await auditLog({ entityType: 'payment', entityId: rows[0].id, eventType: 'created', data: rows[0], createdByRole: 'operator' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Update payment status
app.post('/api/payments/:paymentId/status', async (req, res) => {
  const paymentId = Number(req.params.paymentId);
  const { status, reason } = req.body || {};
  const allowed = ['initiated','pre_funding','funded','in_settlement','settled','failed','cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ error: 'bad status' });
  try {
    const { rows } = await db.query(
      `UPDATE payments SET status=$1, failure_reason=$2, completed_at = CASE WHEN $1 IN ('settled','failed','cancelled') THEN now() ELSE completed_at END
       WHERE id=$3 RETURNING *`,
      [status, reason ?? null, paymentId]
    );
    if (!rows.length) return res.status(404).json({ error: 'not found' });
    await auditLog({ entityType: 'payment', entityId: paymentId, eventType: 'status_changed', data: { status, reason }, createdByRole: 'operator' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Server-Sent Events for audit stream (for Windows desktop dashboard)
app.get('/api/audit/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const onEvent = (record) => {
    res.write(`event: audit\n`);
    res.write(`data: ${JSON.stringify(record)}\n\n`);
  };
  events.on('audit', onEvent);

  req.on('close', () => {
    events.off('audit', onEvent);
    res.end();
  });
});


const PORT = Number(process.env.PORT || 4000);
app.listen(PORT, () => {
  console.log(`[FBR] listening on http://localhost:${PORT}`);
});


