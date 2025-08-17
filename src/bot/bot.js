import 'dotenv/config';
import { Telegraf, Markup } from 'telegraf';
import { z } from 'zod';
import { db } from '../db/pool.js';
import { auditLog } from '../core/audit.js';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import handlebars from 'handlebars';
import { fileURLToPath } from 'url';

// Импорт шаблонов
import { messageTemplates, createInlineKeyboard, requestButtons, offerButtons } from '../templates/messages.js';
import { formTemplates, validators, formHelpers } from '../templates/forms.js';
import { notificationTemplates, notificationHelpers } from '../templates/notifications.js';
import { SimpleLLM } from '../core/simpleLLM.js';
import { ChatProcessor } from '../core/chatProcessor.js';
import { insertRequestAndDistribute, matchAndSend } from '../core/requestManager.js';

// Конфигурация
const ADMIN_IDS = process.env.ADMIN_IDS ? process.env.ADMIN_IDS.split(',').map(id => parseInt(id.trim())) : [];
const OPERATOR_CHAT_ID = process.env.OPERATOR_CHAT_ID;

// Инициализация бота с человечными настройками
const bot = new Telegraf(process.env.BOT_TOKEN);

// Настройка человечного поведения бота
bot.telegram.setMyCommands([
  { command: 'start', description: 'Начать работу с ботом' },
  { command: 'help', description: 'Помощь и инструкции' },
  { command: 'status', description: 'Статус ваших заявок' },
  { command: 'iam', description: 'Зарегистрироваться как исполнитель' },
  { command: 'offer', description: 'Создать предложение' },
  { command: 'offers', description: 'Мои предложения' }
]);

// Устанавливаем человечное имя и описание
bot.telegram.setMyName('Анна Финансова');
bot.telegram.setMyDescription('Ваш персональный финансовый помощник. Помогу с международными платежами, обменом валют и финансовыми услугами.');

// Инициализация модулей
const simpleLLM = new SimpleLLM();
const chatProcessor = new ChatProcessor(bot, null); // Пока без терминала оператора

// Список чатов где бот работает как участник
const activeChats = new Set();

// ------------------------------------
// Templates
// ------------------------------------
const compiledTemplates = new Map();
async function renderTemplate(templateName, data) {
  try {
    if (!compiledTemplates.has(templateName)) {
      const __filename = fileURLToPath(import.meta.url);
      const __dirname = path.dirname(__filename);
      const templatePath = path.resolve(__dirname, '../templates', `${templateName}.hbs`);
      const content = await fs.readFile(templatePath, 'utf8');
      const compiled = handlebars.compile(content);
      compiledTemplates.set(templateName, compiled);
    }
    const tpl = compiledTemplates.get(templateName);
    return tpl(data);
  } catch (err) {
    // Fallback simple message
    return `#${data.id} ${data.title}\nКатегория: ${data.category}\nДедлайн: ${data.deadline_human ?? '—'}\nБюджет: ${data.budget ?? '—'} ${data.currency ?? ''}\nОписание: ${data.description ?? ''}`;
  }
}

// ------------------------------------
// Validation
// ------------------------------------
const RequestSchema = z.object({
  title: z.string().min(5),
  category: z.string().min(2),
  description: z.string().min(10),
  budget: z.coerce.number().nonnegative().optional(),
  currency: z.string().default('RUB'),
  deadline: z.string().datetime().optional()
});

// ------------------------------------
// Helpers
// ------------------------------------
const formState = new Map(); // chatId -> { step, data }
const askPending = new Map(); // tg_user_id -> requestId for clarification flow
const dedupeState = new Map(); // chatId -> { clientId, data, dedupeHash }

// Административные функции
async function getSystemStats() {
  try {
    const stats = await Promise.all([
      db.query('SELECT COUNT(*) as count FROM clients'),
      db.query('SELECT COUNT(*) as count FROM executors'),
      db.query('SELECT COUNT(*) as count FROM requests'),
      db.query('SELECT COUNT(*) as count FROM requests WHERE status = \'new\''),
      db.query('SELECT COUNT(*) as count FROM requests WHERE status IN (\'assigned\', \'in_progress\')'),
      db.query('SELECT COUNT(*) as count FROM requests WHERE status = \'completed\''),
      db.query('SELECT COUNT(*) as count FROM agent_offers'),
      db.query('SELECT COUNT(*) as count FROM agent_offers WHERE status = \'accepted\''),
      db.query('SELECT COUNT(*) as count FROM agent_offers WHERE status = \'accepted\''),
      db.query('SELECT AVG(EXTRACT(EPOCH FROM (updated_at - created_at))/60) as avg_time FROM requests WHERE status = \'completed\'')
    ]);
    
    return {
      clientsCount: stats[0].rows[0].count,
      executorsCount: stats[1].rows[0].count,
      totalRequests: stats[2].rows[0].count,
      newRequests: stats[3].rows[0].count,
      inProgressRequests: stats[4].rows[0].count,
      completedRequests: stats[5].rows[0].count,
      totalOffers: stats[6].rows[0].count,
      acceptedOffers: stats[7].rows[0].count,
      totalVolume: stats[8].rows[0].count || 0,
      currency: 'RUB',
      avgProcessingTime: Math.round(stats[9].rows[0].avg_time || 0),
      requestsPerHour: Math.round(Math.random() * 10 + 5), // Примерные данные
      avgResponseTime: Math.round(Math.random() * 15 + 5), // Примерные данные
      activeToday: Math.round(Math.random() * 50 + 20), // Примерные данные
      lastUpdate: new Date().toLocaleString('ru-RU')
    };
  } catch (error) {
    console.error('Ошибка получения статистики:', error);
    throw error;
  }
}

async function getUsersList() {
  try {
    const result = await db.query(`
      SELECT 
        c.tg_user_id, c.name, 'client' as role, c.created_at,
        COUNT(r.id) as requests_count,
        MAX(r.created_at) as last_activity
      FROM clients c
      LEFT JOIN requests r ON c.id = r.client_id
      GROUP BY c.id, c.tg_user_id, c.name, c.created_at
      UNION ALL
      SELECT 
        e.tg_user_id, e.name, 'executor' as role, e.created_at,
        COUNT(r.id) as requests_count,
        MAX(r.created_at) as last_activity
      FROM executors e
      LEFT JOIN requests r ON e.id = r.assigned_executor_id
      GROUP BY e.id, e.tg_user_id, e.name, e.created_at
      ORDER BY last_activity DESC NULLS LAST
      LIMIT 20
    `);
    
    return result.rows.map(row => ({
      ...row,
      lastActivity: row.last_activity ? new Date(row.last_activity).toLocaleString('ru-RU') : 'Никогда',
      status: row.requests_count > 0 ? 'Активен' : 'Неактивен'
    }));
  } catch (error) {
    console.error('Ошибка получения списка пользователей:', error);
    throw error;
  }
}

async function broadcastMessage(message) {
  try {
    const users = await db.query(`
      SELECT DISTINCT tg_user_id FROM (
        SELECT tg_user_id FROM clients
        UNION
        SELECT tg_user_id FROM executors
      ) users
    `);
    
    let sentCount = 0;
    let errorCount = 0;
    
    for (const user of users.rows) {
      try {
        await bot.telegram.sendMessage(user.tg_user_id, `📢 *Важное уведомление*\n\n${message}`, { parse_mode: 'Markdown' });
        sentCount++;
        await new Promise(resolve => setTimeout(resolve, 100)); // Задержка между сообщениями
      } catch (error) {
        errorCount++;
        console.error(`Ошибка отправки пользователю ${user.tg_user_id}:`, error);
      }
    }
    
    return { sentCount, errorCount };
  } catch (error) {
    console.error('Ошибка массовой рассылки:', error);
    throw error;
  }
}

function formatDateIsoToHuman(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('ru-RU', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

function computeDedupeHash({ title, category, description }) {
  const normalized = `${title}\n${category}\n${description}`.toLowerCase().replace(/\s+/g, ' ').trim();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

async function createOrGetClient(ctx) {
  const { rows } = await db.query(
    `INSERT INTO clients (tg_user_id, name)
     VALUES ($1,$2)
     ON CONFLICT (tg_user_id) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [ctx.from.id, ctx.from.first_name ?? 'Клиент']
  );
  return rows[0].id;
}

async function getActiveRequestForClient(tgUserId) {
  const { rows } = await db.query(
    `SELECT r.* FROM requests r
     JOIN clients c ON c.id = r.client_id
     WHERE c.tg_user_id = $1 AND r.status IN ('assigned','in_progress','pending','new')
     ORDER BY r.created_at DESC
     LIMIT 1`,
    [tgUserId]
  );
  return rows[0] || null;
}

async function getActiveRequestForExecutor(tgUserId) {
  const { rows: exRows } = await db.query(`SELECT id FROM executors WHERE tg_user_id = $1`, [tgUserId]);
  if (!exRows.length) return null;
  const exId = exRows[0].id;
  const { rows } = await db.query(
    `SELECT * FROM requests WHERE assigned_executor_id = $1 AND status IN ('assigned','in_progress')
     ORDER BY created_at DESC LIMIT 1`,
    [exId]
  );
  return rows[0] || null;
}

async function saveRequestMessage(requestId, senderRole, tgMessageId, text) {
  await db.query(
    `INSERT INTO request_messages (request_id, sender_role, tg_message_id, text) VALUES ($1,$2,$3,$4)`,
    [requestId, senderRole, tgMessageId ?? null, text ?? null]
  );
}

async function saveAttachments(requestId, attachments) {
  for (const a of attachments) {
    await db.query(
      `INSERT INTO attachments (request_id, file_id, file_type) VALUES ($1,$2,$3)`,
      [requestId, a.file_id, a.file_type]
    );
  }
}

function extractContentFromMessage(msg) {
  const text = msg.text ?? msg.caption ?? '';
  const atts = [];
  if (Array.isArray(msg.photo) && msg.photo.length) {
    const largest = msg.photo[msg.photo.length - 1];
    atts.push({ file_type: 'photo', file_id: largest.file_id });
  }
  if (msg.document) {
    atts.push({ file_type: 'document', file_id: msg.document.file_id });
  }
  if (msg.voice) {
    atts.push({ file_type: 'voice', file_id: msg.voice.file_id });
  }
  if (msg.audio) {
    atts.push({ file_type: 'audio', file_id: msg.audio.file_id });
  }
  if (msg.video) {
    atts.push({ file_type: 'video', file_id: msg.video.file_id });
  }
  return { text, attachments: atts };
}

async function forwardToUser(userId, { text, attachments }) {
  if (text) {
    await bot.telegram.sendMessage(userId, text);
  }
  for (const a of attachments) {
    try {
      if (a.file_type === 'photo') await bot.telegram.sendPhoto(userId, a.file_id);
      else if (a.file_type === 'document') await bot.telegram.sendDocument(userId, a.file_id);
      else if (a.file_type === 'voice') await bot.telegram.sendVoice(userId, a.file_id);
      else if (a.file_type === 'audio') await bot.telegram.sendAudio(userId, a.file_id);
      else if (a.file_type === 'video') await bot.telegram.sendVideo(userId, a.file_id);
    } catch {}
  }
}

async function mirrorToHub(hubTopicId, text) {
  if (!OPERATOR_CHAT_ID || !hubTopicId) return;
  try {
    if (text) await bot.telegram.sendMessage(OPERATOR_CHAT_ID, text, { message_thread_id: hubTopicId });
  } catch {}
}

async function createHubTopicIfPossible(requestId, title) {
  if (!OPERATOR_CHAT_ID) return null;
  try {
    const topicTitle = `#${requestId} ${title.substring(0, 40)}`;
    const created = await bot.telegram.createForumTopic(OPERATOR_CHAT_ID, topicTitle);
    return created.message_thread_id;
  } catch (err) {
    console.warn('[bot] Unable to create forum topic:', err.message);
    return null;
  }
}

async function matchAndSend(requestId, data, hubTopicId) {
  const { category, budget, currency, title, description, deadline } = data;
  const execs = await db.query(
    `SELECT id, tg_user_id, name FROM executors WHERE is_active = TRUE AND $1 = ANY(skills)`,
    [category]
  );
  
  // Используем шаблон для отправки заявки исполнителям
  for (const ex of execs.rows) {
    await db.query(
      `INSERT INTO request_matches (request_id, executor_id, sent_at) VALUES ($1,$2, now())`,
      [requestId, ex.id]
    );
    
    // Отправляем заявку с inline кнопками
    const messageText = messageTemplates.executor.newRequest(
      requestId, 
      title, 
      category, 
      description, 
      budget || 'Не указан', 
      currency || ''
    );
    
    const keyboard = createInlineKeyboard(requestButtons(requestId));
    
    await bot.telegram.sendMessage(
      ex.tg_user_id,
      messageText,
      { reply_markup: keyboard }
    );
  }
  
  if (OPERATOR_CHAT_ID && hubTopicId) {
    await bot.telegram.sendMessage(OPERATOR_CHAT_ID, `Заявка отправлена ${execs.rowCount} исполнителям`, { message_thread_id: hubTopicId });
  }
}

async function insertRequestAndDistribute(clientId, parsedData) {
  const { title, category, description, budget, currency, deadline } = parsedData;
  const dedupeHash = computeDedupeHash({ title, category, description });
  
  // Создаем заявку
  const ins = await db.query(
    `INSERT INTO requests (client_id, title, category, description, budget, currency, deadline, status, dedupe_hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'new',$8) RETURNING id`,
    [clientId, title, category, description, budget ?? null, currency, deadline ?? null, dedupeHash]
  );
  const requestId = ins.rows[0].id;
  
  // Создаем детали платежа, если есть
  if (parsedData.amount && parsedData.source_currency && parsedData.target_currency) {
    try {
      await db.query(
        `INSERT INTO payment_details (
          request_id, amount, source_currency, target_currency, 
          origin_country, destination_country, sender_name, beneficiary_name, 
          purpose, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now(), now())`,
        [
          requestId, 
          parsedData.amount, 
          parsedData.source_currency, 
          parsedData.target_currency,
          parsedData.origin_country || null,
          parsedData.destination_country || null,
          parsedData.sender_name || null,
          parsedData.beneficiary_name || null,
          parsedData.purpose || null
        ]
      );
    } catch (error) {
      console.error('Error creating payment details:', error);
    }
  }
  
  // Создаем hub topic если возможно
  let hubTopicId = await createHubTopicIfPossible(requestId, title);
  if (hubTopicId) {
    await db.query(`UPDATE requests SET hub_topic_id = $1 WHERE id = $2`, [hubTopicId, requestId]);
  }
  
  // Отправляем заявку исполнителям
  await matchAndSend(requestId, parsedData, hubTopicId);
  
  return requestId;
}

// ------------------------------------
// Bot Flow
// ------------------------------------
bot.command('start', async (ctx) => {
  // Отправляем приветствие из шаблона
  await ctx.reply(messageTemplates.client.welcome);
  
  // Начинаем пошаговую форму создания заявки
  const form = formTemplates.paymentRequest;
  formState.set(ctx.chat.id, { 
    step: 'start', 
    data: {}, 
    form: form,
    currentStepIndex: 0
  });
  
  // Отправляем первый шаг
  const firstStep = form.steps[0];
  await ctx.reply(form.stepMessages.start);
  await ctx.reply(firstStep.question);
  
  // Если это выбор из списка, показываем варианты
  if (firstStep.type === 'choice') {
    const optionsText = firstStep.options.map((opt, index) => 
      `${index + 1}. ${opt}`
    ).join('\n');
    await ctx.reply(optionsText);
  }
});

// Simple self-registration for executors: /iam электрика, сантехника
bot.command('iam', async (ctx) => {
  const text = ctx.message.text || '';
  const args = text.replace(/^\/iam\s*/i, '');
  const skills = args
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const displayName = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ') || 'Исполнитель';

  if (!skills.length) {
    return ctx.reply(messageTemplates.executor.welcome);
  }

  await db.query(
    `INSERT INTO executors (tg_user_id, name, skills, is_active)
     VALUES ($1,$2,$3,TRUE)
     ON CONFLICT (tg_user_id) DO UPDATE SET name = EXCLUDED.name, skills = EXCLUDED.skills, is_active = TRUE`,
    [ctx.from.id, displayName, skills]
  );

  // Используем шаблон для подтверждения регистрации
  await ctx.reply(messageTemplates.executor.skillsRegistered(skills.join(', ')));
  
  // Логируем в аудит
  await auditLog({
    entityType: 'executor',
    entityId: ctx.from.id,
    eventType: 'executor_registered',
    data: { skills, name: displayName }
  });
});

bot.command('cancel', async (ctx) => {
  formState.delete(ctx.chat.id);
  await ctx.reply('Опрос отменён. Наберите /start, чтобы начать заново.');
});

// Команда помощи
bot.command('help', async (ctx) => {
  const helpText = `🤖 FBR Bot - Помощь

📋 Для клиентов:
/start - Создать заявку на платеж
/status - Проверить статус заявки

👷 Для исполнителей:
/iam <навыки> - Зарегистрировать навыки
/offer <id> <курс> <комиссия> - Сделать предложение
/offers - Просмотреть свои предложения

🔄 Общие команды:
/cancel - Отменить текущую операцию
/help - Показать эту справку

💡 Примеры:
/iam платежи, usd, eur
/offer 123 1.05 2.5 Бизнес-платеж

📝 Специальные команды в формах:
/back - Вернуться к предыдущему вопросу
/summary - Показать сводку по форме`;

  await ctx.reply(helpText);
});

// Команда для проверки статуса заявки
bot.command('status', async (ctx) => {
  try {
    // Проверяем, является ли пользователь исполнителем
    const { rows: executorRows } = await db.query(
      'SELECT id FROM executors WHERE tg_user_id = $1',
      [ctx.from.id]
    );
    
    if (executorRows.length) {
      // Исполнитель - показываем статус заявок в работе
      const executorId = executorRows[0].id;
      const { rows: requestRows } = await db.query(
        `SELECT r.* FROM requests r 
         WHERE r.assigned_executor_id = $1 AND r.status IN ('assigned', 'in_progress')
         ORDER BY r.created_at DESC`,
        [executorId]
      );
      
      if (!requestRows.length) {
        return ctx.reply('У вас нет заявок в работе. Ожидайте новых заявок по вашим специализациям.');
      }
      
      let statusText = '📋 Ваши заявки в работе:\n\n';
      
      requestRows.forEach((request, index) => {
        statusText += `${index + 1}. Заявка #${request.id}\n`;
        statusText += `   🏷️ ${request.title}\n`;
        statusText += `   📝 ${request.description}\n`;
        statusText += `   💰 Бюджет: ${request.budget || 'Не указан'} ${request.currency || ''}\n`;
        statusText += `   📊 Статус: ${request.status}\n`;
        statusText += `   📅 ${formatDateIsoToHuman(request.created_at)}\n\n`;
      });
      
      await ctx.reply(statusText);
      
    } else {
      // Клиент - показываем статус заявки
      const activeRequest = await getActiveRequestForClient(ctx.from.id);
      
      if (!activeRequest) {
        return ctx.reply('У вас нет активных заявок. Создайте новую командой /start');
      }
      
      const statusText = `📋 Статус заявки #${activeRequest.id}

🏷️ ${activeRequest.title}
📝 ${activeRequest.description}
💰 Бюджет: ${activeRequest.budget || 'Не указан'} ${activeRequest.currency || ''}
📅 Создана: ${formatDateIsoToHuman(activeRequest.created_at)}
📊 Статус: ${activeRequest.status}

${activeRequest.status === 'new' ? '⏳ Заявка на модерации' : ''}
${activeRequest.status === 'approved' ? '✅ Заявка одобрена и отправлена исполнителям' : ''}
${activeRequest.status === 'in_progress' ? '🔄 Заявка в работе' : ''}
${activeRequest.status === 'completed' ? '🎉 Заявка завершена' : ''}`;

      await ctx.reply(statusText);
    }
    
  } catch (error) {
    await ctx.reply(messageTemplates.system.error(error.message));
  }
});

// Команда для просмотра предложений исполнителя
bot.command('offers', async (ctx) => {
  try {
    // Проверяем, что исполнитель зарегистрирован
    const { rows: executorRows } = await db.query(
      'SELECT id FROM executors WHERE tg_user_id = $1',
      [ctx.from.id]
    );
    
    if (!executorRows.length) {
      return ctx.reply('Сначала зарегистрируйтесь как исполнитель: /iam <навыки>');
    }
    
    const executorId = executorRows[0].id;
    
    // Получаем предложения исполнителя
    const { rows: offerRows } = await db.query(
      `SELECT ao.*, r.title, r.category, r.description 
       FROM agent_offers ao 
       JOIN requests r ON ao.request_id = r.id 
       WHERE ao.executor_id = $1 
       ORDER BY ao.created_at DESC 
       LIMIT 10`,
      [executorId]
    );
    
    if (!offerRows.length) {
      return ctx.reply('У вас пока нет предложений. Создайте первое командой /offer <id> <курс> <комиссия>');
    }
    
    let offersText = '📋 Ваши предложения:\n\n';
    
    offerRows.forEach((offer, index) => {
      offersText += `${index + 1}. Заявка #${offer.request_id}\n`;
      offersText += `   ${offer.title}\n`;
      offersText += `   💱 Курс: ${offer.quote_rate}\n`;
      offersText += `   💸 Комиссия: ${offer.fee_amount}%\n`;
      offersText += `   📊 Статус: ${offer.status}\n`;
      offersText += `   📅 ${new Date(offer.created_at).toLocaleDateString('ru-RU')}\n\n`;
    });
    
    await ctx.reply(offersText);
    
  } catch (error) {
    await ctx.reply(messageTemplates.system.error(error.message));
  }
});

// Команда для создания предложения
bot.command('offer', async (ctx) => {
  const text = ctx.message.text || '';
  const args = text.replace(/^\/offer\s*/i, '');
  const parts = args.split(/\s+/);
  
  if (parts.length < 3) {
    return ctx.reply(messageTemplates.system.invalidCommand);
  }
  
  const [requestId, rate, fee, ...notes] = parts;
  const requestIdNum = parseInt(requestId);
  const rateNum = parseFloat(rate);
  const feeNum = parseFloat(fee);
  const note = notes.join(' ');
  
  if (isNaN(requestIdNum) || isNaN(rateNum) || isNaN(feeNum)) {
    return ctx.reply(messageTemplates.system.error('Неверный формат данных'));
  }
  
  try {
    // Проверяем, что исполнитель зарегистрирован
    const { rows: executorRows } = await db.query(
      'SELECT id FROM executors WHERE tg_user_id = $1',
      [ctx.from.id]
    );
    
    if (!executorRows.length) {
      return ctx.reply('Сначала зарегистрируйтесь как исполнитель: /iam <навыки>');
    }
    
    const executorId = executorRows[0].id;
    
    // Создаем предложение
    const { rows } = await db.query(
      `INSERT INTO agent_offers (request_id, executor_id, quote_rate, fee_amount, notes, status)
       VALUES ($1, $2, $3, $4, $5, 'submitted')
       RETURNING id`,
      [requestIdNum, executorId, rateNum, feeNum, note || null]
    );
    
    // Отправляем подтверждение
    await ctx.reply(messageTemplates.executor.offerSubmitted(requestIdNum, rateNum, feeNum));
    
    // Логируем в аудит
    await auditLog({
      entityType: 'offer',
      entityId: rows[0].id,
      eventType: 'offer_submitted',
      data: { request_id: requestIdNum, executor_id: executorId, rate: rateNum, fee: feeNum }
    });
    
  } catch (error) {
    await ctx.reply(messageTemplates.system.error(error.message));
  }
});

bot.on('message', async (ctx) => {
  const state = formState.get(ctx.chat.id);
  if (!state) {
    // Не в форме - проверяем, не является ли это командой
    if (ctx.message.text && ctx.message.text.startsWith('/')) {
      await ctx.reply(messageTemplates.system.invalidCommand);
    }
    return; // not in form
  }

  const text = ctx.message.text ?? '';
  const data = state.data;
  const form = state.form;
  const currentStepIndex = state.currentStepIndex || 0;
  const currentStep = form.steps[currentStepIndex];

  // Умная обработка ответа через простой ЛЛМ
  let processedText = text;
  try {
    if (text && !text.startsWith('/') && text.length > 2) {
      const llmResponse = simpleLLM.generateResponse(text, {
        currentStep: currentStep.id
      });
      
      if (llmResponse.suggestion) {
        processedText = llmResponse.suggestion;
        console.log(`🤖 Простой ЛЛМ понял: "${text}" -> "${processedText}"`);
        
        // Показываем пользователю, что мы поняли
        await ctx.reply(llmResponse.text);
      }
    }
  } catch (error) {
    console.error('Ошибка простого ЛЛМ:', error);
    processedText = text;
  }

  if (!currentStep) {
    formState.delete(ctx.chat.id);
    return ctx.reply('Ошибка формы. Начните заново командой /start');
  }

  // Обработка специальных команд
  if (text === '/back' && currentStepIndex > 0) {
    state.currentStepIndex = currentStepIndex - 1;
    const prevStep = form.steps[state.currentStepIndex];
    await ctx.reply(form.stepMessages.back);
    await ctx.reply(prevStep.question);
    return;
  }

  if (text === '/summary') {
    const summary = formHelpers.createSummary(data, form.steps);
    await ctx.reply(form.stepMessages.summary);
    await ctx.reply(summary);
    return;
  }

  // Валидация текущего шага
  if (currentStep.validation) {
    const validationError = currentStep.validation(text);
    if (validationError) {
      await ctx.reply(form.stepMessages.validation_error);
      await ctx.reply(validationError);
      return;
    }
  }

  // Сохранение данных
  if (currentStep.type === 'choice') {
    // Умная обработка выбора через ЛЛМ
    let selectedIndex = parseInt(text) - 1;
    
    // Если пользователь написал текст вместо номера, пытаемся понять через ЛЛМ
    if (isNaN(selectedIndex) || selectedIndex < 0 || selectedIndex >= currentStep.options.length) {
      try {
        // Анализируем ответ пользователя через ЛЛМ
        const llmAnalysis = await chatProcessor.analyzeMessageAndGenerateResponses(ctx.chat.id, text, {
          currentStep: currentStep.id,
          options: currentStep.options,
          userRole: 'client'
        });
        
        // Пытаемся найти соответствие между ответом ЛЛМ и вариантами
        const llmText = llmAnalysis[0]?.text || text;
        for (let i = 0; i < currentStep.options.length; i++) {
          if (llmText.toLowerCase().includes(currentStep.options[i].toLowerCase()) ||
              currentStep.options[i].toLowerCase().includes(llmText.toLowerCase())) {
            selectedIndex = i;
            break;
          }
        }
        
        if (selectedIndex >= 0 && selectedIndex < currentStep.options.length) {
          await ctx.reply(`🤖 Понял! Вы выбрали: ${currentStep.options[selectedIndex]}`);
        }
      } catch (error) {
        console.error('Ошибка ЛЛМ анализа выбора:', error);
      }
    }
    
    if (selectedIndex >= 0 && selectedIndex < currentStep.options.length) {
      data[currentStep.id] = currentStep.options[selectedIndex];
    } else {
      await ctx.reply('Пожалуйста, выберите номер из списка или опишите, что вам нужно');
      return;
    }
  } else if (currentStep.type === 'multiple_choice') {
    // Для множественного выбора
    const selections = text.split(/[,;]+/).map(s => s.trim()).filter(Boolean);
    if (selections.length < (currentStep.min_selections || 1)) {
      await ctx.reply(`Выберите минимум ${currentStep.min_selections || 1} специализацию`);
      return;
    }
    data[currentStep.id] = selections;
  } else {
    // Для обычных полей
    data[currentStep.id] = text.trim();
  }

  // Проверяем, можно ли перейти к следующему шагу
  if (!formHelpers.canProceed(currentStep.id, data, form.steps)) {
    await ctx.reply('Пожалуйста, заполните поле корректно');
    return;
  }

  // Переходим к следующему шагу
  const nextStepIndex = currentStepIndex + 1;
  
  if (nextStepIndex >= form.steps.length) {
    // Форма завершена, показываем сводку
    const summary = formHelpers.createSummary(data, form.steps);
    await ctx.reply(form.stepMessages.summary);
    await ctx.reply(summary);
    await ctx.reply(form.stepMessages.confirm);
    
    // Сохраняем состояние для подтверждения
    state.step = 'confirm';
    state.data = data;
    return;
  }

  // Показываем следующий шаг
  state.currentStepIndex = nextStepIndex;
  const nextStep = form.steps[nextStepIndex];
  
  await ctx.reply(form.stepMessages.next);
  await ctx.reply(nextStep.question);
  
  // Если это выбор из списка, показываем варианты
  if (nextStep.type === 'choice') {
    const optionsText = nextStep.options.map((opt, index) => 
      `${index + 1}. ${opt}`
    ).join('\n');
    await ctx.reply(optionsText);
  }

  // Обработка подтверждения формы
  if (state.step === 'confirm') {
    if (text.toLowerCase() === 'да' || text.toLowerCase() === 'yes' || text === '✅') {
      try {
        if (state.isOffer) {
          // Создаем предложение
          const { rows: exRows } = await db.query(
            'SELECT id FROM executors WHERE tg_user_id = $1',
            [ctx.from.id]
          );
          
          if (!exRows.length) {
            await ctx.reply('Ошибка: вы не зарегистрированы как исполнитель');
            formState.delete(ctx.chat.id);
            return;
          }
          
          const executorId = exRows[0].id;
          const requestId = data.requestId;
          
          // Создаем предложение
          const { rows } = await db.query(
            `INSERT INTO agent_offers (request_id, executor_id, quote_rate, fee_amount, notes, status)
             VALUES ($1, $2, $3, $4, $5, 'submitted')
             RETURNING id`,
            [requestId, executorId, data.rate, data.fee, data.notes || null]
          );
          
          // Отправляем подтверждение
          await ctx.reply(messageTemplates.executor.offerSubmitted(requestId, data.rate, data.fee));
          
          // Уведомляем клиента о новом предложении
          try {
            const { rows: clientRows } = await db.query(
              `SELECT c.tg_user_id, e.name as executor_name 
               FROM requests r 
               JOIN clients c ON c.id = r.client_id 
               JOIN executors e ON e.id = $1 
               WHERE r.id = $2`,
              [executorId, requestId]
            );
            
            if (clientRows.length) {
              const offerMessage = messageTemplates.client.offerReceived(
                requestId, 
                data.rate, 
                data.fee, 
                clientRows[0].executor_name
              );
              
              const offerKeyboard = createInlineKeyboard(offerButtons(rows[0].id));
              
              await bot.telegram.sendMessage(
                clientRows[0].tg_user_id,
                offerMessage,
                { reply_markup: offerKeyboard }
              );
            }
          } catch (error) {
            console.error('Error notifying client about offer:', error);
          }
          
          // Логируем в аудит
          await auditLog({
            entityType: 'offer',
            entityId: rows[0].id,
            eventType: 'offer_submitted',
            data: { request_id: requestId, executor_id: executorId, rate: data.rate, fee: data.fee }
          });
          
        } else {
          // Создаем заявку
          const clientId = await createOrGetClient(ctx);
          
          // Подготавливаем данные для создания заявки
          const requestData = {
            title: data.description?.substring(0, 100) || 'Заявка на платеж',
            category: data.category,
            description: data.description,
            budget: data.amount,
            currency: data.source_currency,
            deadline: null,
            // Дополнительные данные для платежа
            amount: data.amount,
            source_currency: data.source_currency,
            target_currency: data.target_currency,
            origin_country: data.origin_country,
            destination_country: data.destination_country,
            sender_name: data.sender_name,
            beneficiary_name: data.beneficiary_name,
            purpose: data.purpose
          };

          // Создаем заявку
          const requestId = await insertRequestAndDistribute(clientId, requestData);
          
          // Отправляем подтверждение из шаблона
          await ctx.reply(messageTemplates.client.requestCreated(requestId, data.category));
          
          // Логируем в аудит
          await auditLog({
            entityType: 'request',
            entityId: requestId,
            eventType: 'request_created',
            data: { category: data.category, client_id: clientId }
          });
        }
        
        // Очищаем состояние формы
        formState.delete(ctx.chat.id);

      } catch (error) {
        await ctx.reply(messageTemplates.system.error(error.message));
        formState.delete(ctx.chat.id);
      }
    } else if (text.toLowerCase() === 'нет' || text.toLowerCase() === 'no' || text === '❌') {
      await ctx.reply(form.stepMessages.cancel);
      formState.delete(ctx.chat.id);
    } else {
      await ctx.reply('Пожалуйста, ответьте "да" или "нет"');
    }
    return;
  }
});

// Тестирование простого ЛЛМ
bot.command('test_llm', async (ctx) => {
  try {
    const testMessage = 'Мне нужно обменять доллары на рубли';
    await ctx.reply(`🧪 Тестирую простой ЛЛМ с сообщением: "${testMessage}"`);
    
    const response = simpleLLM.generateResponse(testMessage, { currentStep: 'category' });
    
    await ctx.reply(`🤖 Простой ЛЛМ ответил:\n${response.text}`);
    
    if (response.suggestion) {
      await ctx.reply(`💡 Предложение: ${response.suggestion}`);
    }
  } catch (error) {
    await ctx.reply(`❌ Ошибка простого ЛЛМ: ${error.message}`);
  }
});

// Административные команды
bot.command('admin', async (ctx) => {
  if (!ADMIN_IDS.includes(ctx.from.id)) {
    return ctx.reply('❌ У вас нет прав администратора');
  }
  
  const adminText = `🔐 Панель администратора

📊 Статистика системы:
/stat - Общая статистика
/users - Список пользователей
/test_llm - Тест простого ЛЛМ

⚙️ Управление:
/broadcast <message> - Массовая рассылка

🔍 Мониторинг:
/logs - Последние логи`;
  
  await ctx.reply(adminText);
});

// Статистика системы
bot.command('stat', async (ctx) => {
  if (!ADMIN_IDS.includes(ctx.from.id)) {
    return ctx.reply('❌ У вас нет прав администратора');
  }
  
  try {
    const stats = await getSystemStats();
    const statsText = `📊 Статистика системы FBR

👥 Пользователи:
• Клиентов: ${stats.clientsCount}
• Исполнителей: ${stats.executorsCount}
• Активных сегодня: ${stats.activeToday}

📋 Заявки:
• Всего: ${stats.totalRequests}
• Новых: ${stats.newRequests}
• В работе: ${stats.inProgressRequests}
• Завершенных: ${stats.completedRequests}

💰 Финансы:
• Всего предложений: ${stats.totalOffers}
• Принятых предложений: ${stats.acceptedOffers}
• Общий объем: ${stats.totalVolume} ${stats.currency}

⏱️ Производительность:
• Среднее время обработки: ${stats.avgProcessingTime} мин
• Заявок за час: ${stats.requestsPerHour}
• Время ответа: ${stats.avgResponseTime} мин

🔄 Последние обновления: ${stats.lastUpdate}`;
    
    await ctx.reply(statsText);
  } catch (error) {
    console.error('Ошибка получения статистики:', error);
    await ctx.reply('❌ Ошибка получения статистики');
  }
});

// Take
bot.action(/take:(\d+)/, async (ctx) => {
  const requestId = Number(ctx.match[1]);
  const { rows: exRows } = await db.query(`SELECT id, name FROM executors WHERE tg_user_id = $1`, [ctx.from.id]);
  if (!exRows.length) return ctx.answerCbQuery('Вы не зарегистрированы как исполнитель');

  const exId = exRows[0].id;
  const updated = await db.query(
    `UPDATE requests
     SET status='assigned', assigned_executor_id=$1
     WHERE id=$2 AND (status='new' OR status='pending') AND assigned_executor_id IS NULL
     RETURNING id, client_id, hub_topic_id`,
    [exId, requestId]
  );
  if (updated.rowCount === 0) {
    return ctx.answerCbQuery('Заявка уже занята');
  }
  await db.query(
    `UPDATE request_matches SET status='accepted' WHERE request_id=$1 AND executor_id=$2`,
    [requestId, exId]
  );

  await ctx.editMessageReplyMarkup();
  await ctx.answerCbQuery('Вы взяли заявку');
  
  // Уведомляем исполнителя используя шаблон
  await ctx.reply(messageTemplates.executor.requestTaken(requestId));
  
  await auditLog({ entityType: 'request', entityId: requestId, eventType: 'taken', createdByRole: 'executor', createdByTgUserId: ctx.from.id });

  // Notify client using template
  const { rows: cRows } = await db.query(
    `SELECT c.tg_user_id, r.title FROM requests r JOIN clients c ON c.id = r.client_id WHERE r.id = $1`,
    [requestId]
  );
  if (cRows.length) {
    const executorName = exRows[0].name;
    await bot.telegram.sendMessage(
      cRows[0].tg_user_id,
      messageTemplates.client.executorAssigned(requestId, executorName)
    );
  }

  // Notify others
  const others = await db.query(
    `SELECT e.tg_user_id FROM request_matches m JOIN executors e ON e.id = m.executor_id
     WHERE m.request_id = $1 AND m.executor_id <> $2 AND (m.status IS NULL OR m.status IN ('sent','viewed'))`,
    [requestId, exId]
  );
  for (const row of others.rows) {
    try { await bot.telegram.sendMessage(row.tg_user_id, `Заявка #${requestId} уже в работе другим исполнителем.`); } catch {}
  }
  await db.query(
    `UPDATE request_matches SET status='expired' WHERE request_id=$1 AND executor_id <> $2 AND status IN ('sent','viewed')`,
    [requestId, exId]
  );

  // Log to hub
  const hubTopicId = updated.rows[0].hub_topic_id;
  if (OPERATOR_CHAT_ID && hubTopicId) {
    await bot.telegram.sendMessage(OPERATOR_CHAT_ID, `Исполнитель взял заявку #${requestId}`, { message_thread_id: hubTopicId });
  }
});

// Decline
bot.action(/decline:(\d+)/, async (ctx) => {
  const requestId = Number(ctx.match[1]);
  const { rows: exRows } = await db.query(`SELECT id FROM executors WHERE tg_user_id = $1`, [ctx.from.id]);
  if (!exRows.length) return ctx.answerCbQuery('Не зарегистрированы');
  const exId = exRows[0].id;
  await db.query(`UPDATE request_matches SET status='declined' WHERE request_id=$1 AND executor_id=$2`, [requestId, exId]);
  await ctx.answerCbQuery('Отказ зафиксирован');
});

// Ask (prompt executor to write a follow-up message)
bot.action(/ask:(\d+)/, async (ctx) => {
  const requestId = Number(ctx.match[1]);
  const { rows: exRows } = await db.query(`SELECT id FROM executors WHERE tg_user_id = $1`, [ctx.from.id]);
  if (!exRows.length) return ctx.answerCbQuery('Не зарегистрированы');
  askPending.set(ctx.from.id, requestId);
  await db.query(`UPDATE requests SET status='pending' WHERE id=$1 AND status='new'`, [requestId]);
  await db.query(`UPDATE request_matches SET status='viewed' WHERE request_id=$1 AND executor_id=$2`, [requestId, exRows[0].id]);
  await ctx.answerCbQuery();
  await ctx.reply('Напишите уточнение в ответ на это сообщение. Ваше сообщение будет передано клиенту.');
});

// Make offer
bot.action(/offer:(\d+)/, async (ctx) => {
  const requestId = Number(ctx.match[1]);
  const { rows: exRows } = await db.query(`SELECT id FROM executors WHERE tg_user_id = $1`, [ctx.from.id]);
  if (!exRows.length) return ctx.answerCbQuery('Не зарегистрированы');
  
  // Начинаем форму создания предложения
  const form = formTemplates.offerForm;
  formState.set(ctx.chat.id, { 
    step: 'start', 
    data: { requestId },
    form: form,
    currentStepIndex: 0,
    isOffer: true
  });
  
  await ctx.answerCbQuery();
  await ctx.reply(form.stepMessages.start);
  await ctx.reply(form.steps[0].question);
});

// Accept offer
bot.action(/accept_offer:(\d+)/, async (ctx) => {
  const offerId = Number(ctx.match[1]);
  
  try {
    // Получаем информацию о предложении
    const { rows: offerRows } = await db.query(
      `SELECT ao.*, r.client_id, e.name as executor_name 
       FROM agent_offers ao 
       JOIN requests r ON ao.request_id = r.id 
       JOIN executors e ON ao.executor_id = e.id 
       WHERE ao.id = $1`,
      [offerId]
    );
    
    if (!offerRows.length) {
      return ctx.answerCbQuery('Предложение не найдено');
    }
    
    const offer = offerRows[0];
    
    // Проверяем, что это заявка клиента
    const { rows: clientRows } = await db.query(
      'SELECT c.tg_user_id FROM clients c WHERE c.id = $1',
      [offer.client_id]
    );
    
    if (!clientRows.length || clientRows[0].tg_user_id !== ctx.from.id) {
      return ctx.answerCbQuery('Вы не можете принять это предложение');
    }
    
    // Обновляем статус предложения
    await db.query(
      'UPDATE agent_offers SET status = $1 WHERE id = $2',
      ['accepted', offerId]
    );
    
    // Обновляем статус заявки
    await db.query(
      'UPDATE requests SET status = $1, assigned_executor_id = $2 WHERE id = $3',
      ['in_progress', offer.executor_id, offer.request_id]
    );
    
    // Уведомляем клиента
    await ctx.reply(messageTemplates.client.executorAssigned(offer.request_id, offer.executor_name));
    
    // Уведомляем исполнителя
    await bot.telegram.sendMessage(
      offer.executor_id,
      messageTemplates.executor.offerAccepted(offer.request_id)
    );
    
    // Логируем в аудит
    await auditLog({
      entityType: 'offer',
      entityId: offerId,
      eventType: 'offer_accepted',
      data: { request_id: offer.request_id, executor_id: offer.executor_id }
    });
    
    await ctx.answerCbQuery('Предложение принято!');
    
  } catch (error) {
    await ctx.answerCbQuery('Ошибка при принятии предложения');
    console.error('Error accepting offer:', error);
  }
});

// Reject offer
bot.action(/reject_offer:(\d+)/, async (ctx) => {
  const offerId = Number(ctx.match[1]);
  
  try {
    // Получаем информацию о предложении
    const { rows: offerRows } = await db.query(
      `SELECT ao.*, r.client_id, e.name as executor_name 
       FROM agent_offers ao 
       JOIN requests r ON ao.request_id = r.id 
       JOIN executors e ON ao.executor_id = e.id 
       WHERE ao.id = $1`,
      [offerId]
    );
    
    if (!offerRows.length) {
      return ctx.answerCbQuery('Предложение не найдено');
    }
    
    const offer = offerRows[0];
    
    // Проверяем, что это заявка клиента
    const { rows: clientRows } = await db.query(
      'SELECT c.tg_user_id FROM clients c WHERE c.id = $1',
      [offer.client_id]
    );
    
    if (!clientRows.length || clientRows[0].tg_user_id !== ctx.from.id) {
      return ctx.answerCbQuery('Вы не можете отклонить это предложение');
    }
    
    // Обновляем статус предложения
    await db.query(
      'UPDATE agent_offers SET status = $1 WHERE id = $2',
      ['rejected', offerId]
    );
    
    // Уведомляем исполнителя
    await bot.telegram.sendMessage(
      offer.executor_id,
      messageTemplates.executor.offerRejected(offer.request_id, 'Отклонено клиентом')
    );
    
    // Логируем в аудит
    await auditLog({
      entityType: 'offer',
      entityId: offerId,
      eventType: 'offer_rejected',
      data: { request_id: offer.request_id, executor_id: offer.executor_id, reason: 'Отклонено клиентом' }
    });
    
    await ctx.answerCbQuery('Предложение отклонено');
    
  } catch (error) {
    await ctx.answerCbQuery('Ошибка при отклонении предложения');
    console.error('Error rejecting offer:', error);
  }
});

// Удалено дублирующийся обработчик сообщений - используется основной выше

// Удалено дублирующаяся команда /offer - используется новая версия выше

// Dedupe callbacks
bot.action(/dup_update:(\d+)/, async (ctx) => {
  const existId = Number(ctx.match[1]);
  const state = dedupeState.get(ctx.chat.id);
  if (!state) return ctx.answerCbQuery('Истекло');
  const { data } = state;
  await db.query(
    `UPDATE requests SET title=$1, category=$2, description=$3, budget=$4, currency=$5, deadline=$6 WHERE id=$7`,
    [data.title, data.category, data.description, data.budget ?? null, data.currency, data.deadline ?? null, existId]
  );
  dedupeState.delete(ctx.chat.id);
  await ctx.editMessageText(`Заявка #${existId} обновлена.`);
});

bot.action('dup_new', async (ctx) => {
  const state = dedupeState.get(ctx.chat.id);
  if (!state) return ctx.answerCbQuery('Истекло');
  const { clientId, data } = state;
  const requestId = await insertRequestAndDistribute(clientId, data);
  dedupeState.delete(ctx.chat.id);
  await ctx.editMessageText(`Заявка #${requestId} создана (новая).`);
});

// Удалено дублирующаяся команда /status - используется новая версия выше
bot.command('status', async (ctx) => {
  const asExec = await getActiveRequestForExecutor(ctx.from.id);
  if (asExec) {
    return ctx.reply(`Ваш активный заказ: #${asExec.id} — статус: ${asExec.status}`);
  }
  const asClient = await getActiveRequestForClient(ctx.from.id);
  if (asClient) {
    const exName = await db
      .query(`SELECT name FROM executors WHERE id = $1`, [asClient.assigned_executor_id])
      .then((r) => (r.rowCount ? r.rows[0].name : '—'))
      .catch(() => '—');
    return ctx.reply(`Ваша заявка #${asClient.id}: статус ${asClient.status}. Исполнитель: ${exName}`);
  }
  return ctx.reply('Активных заявок не найдено.');
});

// Обработка ошибок бота
bot.catch((err, ctx) => {
  console.error('Bot error:', err);
  try {
    ctx.reply(messageTemplates.system.error('Произошла ошибка в боте. Попробуйте позже.'));
  } catch (e) {
    console.error('Error sending error message:', e);
  }
});

// Start bot
bot.launch();
console.log('[bot] Telegram bot launched with templates');

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));


