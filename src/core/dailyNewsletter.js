// Модуль ежедневной рассылки для FBR
import { pool } from '../db/pool.js';
import { auditLog } from './audit.js';
import { messageTemplates, createInlineKeyboard, requestButtons } from '../templates/messages.js';
import { notificationTemplates } from '../templates/notifications.js';

export class DailyNewsletter {
  constructor(bot) {
    this.bot = bot;
    this.schedule = null;
    this.isRunning = false;
  }

  // Запуск планировщика рассылок
  start() {
    if (this.isRunning) {
      console.log('📧 Рассылка уже запущена');
      return;
    }

    // Запускаем рассылку каждый день в 9:00
    this.schedule = setInterval(() => {
      const now = new Date();
      if (now.getHours() === 9 && now.getMinutes() === 0) {
        this.sendDailyNewsletter();
      }
    }, 60000); // Проверяем каждую минуту

    this.isRunning = true;
    console.log('📧 Ежедневная рассылка запущена (9:00 каждый день)');
    
    // Запускаем первую рассылку если сейчас 9:00
    const now = new Date();
    if (now.getHours() === 9 && now.getMinutes() === 0) {
      this.sendDailyNewsletter();
    }
  }

  // Остановка планировщика
  stop() {
    if (this.schedule) {
      clearInterval(this.schedule);
      this.schedule = null;
    }
    this.isRunning = false;
    console.log('📧 Ежедневная рассылка остановлена');
  }

  // Основная рассылка
  async sendDailyNewsletter() {
    try {
      console.log('📧 Начинаем ежедневную рассылку...');
      
      // Получаем всех активных клиентов
      const clients = await this.getActiveClients();
      console.log(`📧 Найдено ${clients.length} активных клиентов`);

      // Получаем статистику за вчера
      const yesterdayStats = await this.getYesterdayStats();
      
      // Получаем новые предложения
      const newOffers = await this.getNewOffers();
      
      // Получаем активные заявки
      const activeRequests = await this.getActiveRequests();

      let successCount = 0;
      let errorCount = 0;

      for (const client of clients) {
        try {
          await this.sendClientNewsletter(client, yesterdayStats, newOffers, activeRequests);
          successCount++;
          
          // Небольшая задержка между сообщениями
          await this.delay(1000);
          
        } catch (error) {
          console.error(`❌ Ошибка отправки клиенту ${client.tg_user_id}:`, error);
          errorCount++;
        }
      }

      console.log(`📧 Рассылка завершена: ${successCount} успешно, ${errorCount} ошибок`);
      
      // Логируем в аудит
      await auditLog({
        entityType: 'newsletter',
        entityId: Date.now(),
        action: 'daily_newsletter_sent',
        details: {
          success_count: successCount,
          error_count: errorCount,
          total_clients: clients.length,
          stats: yesterdayStats,
          new_offers: newOffers.length,
          active_requests: activeRequests.length
        }
      });

    } catch (error) {
      console.error('❌ Ошибка ежедневной рассылки:', error);
    }
  }

  // Отправка рассылки конкретному клиенту
  async sendClientNewsletter(client, stats, newOffers, activeRequests) {
    const message = this.createNewsletterMessage(client, stats, newOffers, activeRequests);
    
    // Отправляем основное сообщение
    await this.bot.telegram.sendMessage(client.tg_user_id, message, {
      parse_mode: 'HTML',
      disable_web_page_preview: true
    });

    // Если есть активные заявки клиента, отправляем их
    const clientRequests = activeRequests.filter(req => req.client_id === client.id);
    if (clientRequests.length > 0) {
      await this.sendClientRequests(client, clientRequests);
    }

    // Если есть новые предложения по заявкам клиента, отправляем их
    const clientOffers = newOffers.filter(offer => 
      clientRequests.some(req => req.id === offer.request_id)
    );
    if (clientOffers.length > 0) {
      await this.sendClientOffers(client, clientOffers);
    }
  }

  // Создание сообщения рассылки
  createNewsletterMessage(client, stats, newOffers, activeRequests) {
    const now = new Date();
    const greeting = this.getGreeting(now);
    
    let message = `${greeting}, ${client.name || 'клиент'}! 👋\n\n`;
    message += `📊 <b>Статистика за вчера:</b>\n`;
    message += `• Новых заявок: ${stats.new_requests}\n`;
    message += `• Выполнено: ${stats.completed_requests}\n`;
    message += `• Общий объем: ${stats.total_volume} ${stats.currency || 'RUB'}\n\n`;
    
    message += `💡 <b>Наши услуги:</b>\n`;
    message += `• 💱 Обмен валют по лучшим курсам\n`;
    message += `• 🌍 Международные переводы\n`;
    message += `• 💳 Платежные карты\n`;
    message += `• 🏦 Банковские переводы\n`;
    message += `• 🔐 Криптовалютные операции\n\n`;
    
    message += `📈 <b>Специальные предложения:</b>\n`;
    message += `• Скидка 0.5% на обмены от 100,000 RUB\n`;
    message += `• Бесплатные переводы в страны СНГ\n`;
    message += `• Кэшбэк 0.1% на все операции\n\n`;
    
    message += `🎯 <b>Ваши активные заявки:</b> ${activeRequests.filter(req => req.client_id === client.id).length}\n`;
    message += `💼 <b>Новые предложения:</b> ${newOffers.filter(offer => 
      activeRequests.some(req => req.id === offer.request_id && req.client_id === client.id)
    ).length}\n\n`;
    
    message += `💬 <b>Команды:</b>\n`;
    message += `/start - Главное меню\n`;
    message += `/status - Статус заявок\n`;
    message += `/help - Помощь\n\n`;
    
    message += `🕐 <i>Рассылка отправлена: ${now.toLocaleString('ru-RU')}</i>`;
    
    return message;
  }

  // Отправка активных заявок клиента
  async sendClientRequests(client, requests) {
    if (requests.length === 0) return;

    const message = `📋 <b>Ваши активные заявки:</b>\n\n`;
    
    for (const request of requests) {
      const statusEmoji = this.getStatusEmoji(request.status);
      const requestMessage = `${statusEmoji} <b>${request.title}</b>\n`;
      const requestMessage2 = `💰 Сумма: ${request.budget} ${request.currency}\n`;
      const requestMessage3 = `📅 Создана: ${new Date(request.created_at).toLocaleDateString('ru-RU')}\n`;
      const requestMessage4 = `📊 Статус: ${request.status}\n\n`;
      
      await this.bot.telegram.sendMessage(client.tg_user_id, 
        message + requestMessage + requestMessage2 + requestMessage3 + requestMessage4, {
        parse_mode: 'HTML',
        reply_markup: createInlineKeyboard(requestButtons(request.id))
      });
    }
  }

  // Отправка новых предложений клиенту
  async sendClientOffers(client, offers) {
    if (offers.length === 0) return;

    const message = `💼 <b>Новые предложения по вашим заявкам:</b>\n\n`;
    
    for (const offer of offers) {
      const offerMessage = `🎯 <b>Заявка:</b> ${offer.request_title}\n`;
      const offerMessage2 = `👤 <b>Исполнитель:</b> ${offer.executor_name}\n`;
      const offerMessage3 = `💰 <b>Стоимость:</b> ${offer.price} ${offer.currency}\n`;
      const offerMessage4 = `⏰ <b>Срок:</b> ${offer.delivery_time}\n\n`;
      
      await this.bot.telegram.sendMessage(client.tg_user_id, 
        message + offerMessage + offerMessage2 + offerMessage3 + offerMessage4, {
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '✅ Принять', callback_data: `accept_offer:${offer.id}` },
              { text: '❌ Отклонить', callback_data: `reject_offer:${offer.id}` }
            ]
          ]
        }
      });
    }
  }

  // Получение активных клиентов
  async getActiveClients() {
    const query = `
      SELECT DISTINCT c.id, c.tg_user_id, c.name, c.created_at
      FROM clients c
      INNER JOIN requests r ON c.id = r.client_id
      WHERE r.created_at >= NOW() - INTERVAL '30 days'
        AND r.status NOT IN ('completed', 'cancelled')
      ORDER BY c.created_at DESC
    `;
    
    const result = await pool.query(query);
    return result.rows;
  }

  // Получение статистики за вчера
  async getYesterdayStats() {
    const query = `
      SELECT 
        COUNT(*) as new_requests,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_requests,
        COALESCE(SUM(budget), 0) as total_volume,
        'RUB' as currency
      FROM requests 
      WHERE DATE(created_at) = CURRENT_DATE - INTERVAL '1 day'
    `;
    
    const result = await pool.query(query);
    return result.rows[0] || { new_requests: 0, completed_requests: 0, total_volume: 0, currency: 'RUB' };
  }

  // Получение новых предложений
  async getNewOffers() {
    const query = `
      SELECT 
        ao.id,
        ao.request_id,
        ao.price,
        ao.currency,
        ao.delivery_time,
        ao.created_at,
        r.title as request_title,
        e.name as executor_name
      FROM agent_offers ao
      INNER JOIN requests r ON ao.request_id = r.id
      INNER JOIN executors e ON ao.executor_id = e.id
      WHERE ao.created_at >= NOW() - INTERVAL '24 hours'
        AND ao.status = 'pending'
      ORDER BY ao.created_at DESC
    `;
    
    const result = await pool.query(query);
    return result.rows;
  }

  // Получение активных заявок
  async getActiveRequests() {
    const query = `
      SELECT 
        r.id,
        r.client_id,
        r.title,
        r.budget,
        r.currency,
        r.status,
        r.created_at
      FROM requests r
      WHERE r.status NOT IN ('completed', 'cancelled')
      ORDER BY r.created_at DESC
    `;
    
    const result = await pool.query(query);
    return result.rows;
  }

  // Получение приветствия в зависимости от времени
  getGreeting(date) {
    const hour = date.getHours();
    
    if (hour >= 5 && hour < 12) return 'Доброе утро';
    if (hour >= 12 && hour < 17) return 'Добрый день';
    if (hour >= 17 && hour < 23) return 'Добрый вечер';
    return 'Доброй ночи';
  }

  // Получение эмодзи статуса
  getStatusEmoji(status) {
    const statusEmojis = {
      'pending': '⏳',
      'in_progress': '🔄',
      'review': '👀',
      'approved': '✅',
      'rejected': '❌',
      'completed': '🎉',
      'cancelled': '🚫'
    };
    return statusEmojis[status] || '📋';
  }

  // Задержка между сообщениями
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Принудительная отправка рассылки (для тестирования)
  async forceSend() {
    console.log('📧 Принудительная отправка рассылки...');
    await this.sendDailyNewsletter();
  }

  // Отправка тестовой рассылки конкретному пользователю
  async sendTestNewsletter(tgUserId) {
    try {
      const client = await this.getClientByTgId(tgUserId);
      if (!client) {
        throw new Error('Клиент не найден');
      }

      const stats = await this.getYesterdayStats();
      const newOffers = await this.getNewOffers();
      const activeRequests = await this.getActiveRequests();

      await this.sendClientNewsletter(client, stats, newOffers, activeRequests);
      console.log(`📧 Тестовая рассылка отправлена пользователю ${tgUserId}`);
      
    } catch (error) {
      console.error('❌ Ошибка тестовой рассылки:', error);
      throw error;
    }
  }

  // Получение клиента по Telegram ID
  async getClientByTgId(tgUserId) {
    const query = 'SELECT * FROM clients WHERE tg_user_id = $1';
    const result = await pool.query(query, [tgUserId]);
    return result.rows[0];
  }
}
