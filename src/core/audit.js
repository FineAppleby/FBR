import { EventEmitter } from 'events';
import { db } from '../db/pool.js';

export const events = new EventEmitter();

export async function auditLog({
  entityType,
  entityId,
  eventType,
  data = {},
  createdByRole = 'system',
  createdByTgUserId = null
}) {
  const { rows } = await db.query(
    `INSERT INTO audit_logs (entity_type, entity_id, event_type, data, created_by_role, created_by_tg_user_id)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING id, created_at`,
    [entityType, entityId, eventType, data, createdByRole, createdByTgUserId]
  );
  const record = {
    id: rows[0].id,
    entity_type: entityType,
    entity_id: entityId,
    event_type: eventType,
    data,
    created_by_role: createdByRole,
    created_by_tg_user_id: createdByTgUserId,
    created_at: rows[0].created_at
  };
  events.emit('audit', record);
  return record;
}


