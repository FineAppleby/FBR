// Модуль обработки сообщений в рабочих чатах FBR

import { db } from '../db/pool.js';
import { auditLog } from './audit.js';
import { SimpleLLM } from './simpleLLM.js';

export class ChatProcessor {
  constructor(bot, operatorTerminal) {
    this.bot = bot;
    this.operatorTerminal = operatorTerminal;
    this.simpleLLM = new SimpleLLM();
    this.pendingRequests = new Map(); // chatId -> { message, response, timestamp }
    this.activeChats = new Set(); // ID активных чатов для мониторинга
  }

  // Добавить чат для мониторинга
  addChatForMonitoring(chatId, chatTitle = '') {
    this.activeChats.add(chatId);
    console.log(`📱 Добавлен чат для мониторинга: ${chatId} (${chatTitle})`);
    
    // Сохраняем в БД
    this.saveChatToDatabase(chatId, chatTitle);
  }

  // Убрать чат из мониторинга
  removeChatFromMonitoring(chatId) {
    this.activeChats.delete(chatId);
    console.log(`📱 Убран чат из мониторинга: ${chatId}`);
  }

  // Обработка входящего сообщения в чате
  async processChatMessage(chatId, message, sender) {
    try {
      // Проверяем, активен ли чат
      if (!this.activeChats.has(chatId)) {
        return;
      }

      const text = message.text || '';
      if (!text || text.startsWith('/')) {
        return; // Игнорируем команды и пустые сообщения
      }

      console.log(`📱 Обрабатываю сообщение в чате ${chatId}: "${text}"`);

      // Анализируем сообщение через простой ЛЛМ
      const llmResponse = this.simpleLLM.generateResponse(text, {
        currentStep: 'free_form',
        context: 'chat_message'
      });

      // Если ЛЛМ что-то понял, создаем запрос для оператора
      if (llmResponse.suggestion || text.length > 10) {
        const request = {
          chatId,
          message: text,
          sender: sender.first_name || sender.username || 'Неизвестный',
          senderId: sender.id,
          timestamp: new Date(),
          llmResponse,
          status: 'pending'
        };

        // Сохраняем запрос
        this.pendingRequests.set(`${chatId}_${Date.now()}`, request);

        // Уведомляем оператора
        await this.notifyOperator(request);

        // Логируем в аудит
        await auditLog({
          entityType: 'chat_message',
          entityId: chatId,
          action: 'message_processed',
          details: {
            chat_id: chatId,
            sender_id: sender.id,
            message_length: text.length,
            llm_understood: !!llmResponse.suggestion
          }
        });

        console.log(`✅ Сообщение обработано и передано оператору`);
      }

    } catch (error) {
      console.error('❌ Ошибка обработки сообщения чата:', error);
    }
  }

  // Уведомление оператора о новом сообщении
  async notifyOperator(request) {
    try {
      // Уведомляем через терминал оператора
      if (this.operatorTerminal) {
        this.operatorTerminal.notifyChatMessage(request);
      }

      // Отправляем уведомление в специальный канал операторов
      const operatorChatId = process.env.OPERATOR_CHAT_ID;
      if (operatorChatId) {
        const notification = this.formatOperatorNotification(request);
        await this.bot.telegram.sendMessage(operatorChatId, notification, {
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [
              [
                { text: '✅ Одобрить', callback_data: `approve_chat_${request.chatId}_${Date.now()}` },
                { text: '❌ Отклонить', callback_data: `reject_chat_${request.chatId}_${Date.now()}` }
              ],
              [
                { text: '✏️ Редактировать', callback_data: `edit_chat_${request.chatId}_${Date.now()}` },
                { text: '🔍 Детали', callback_data: `details_chat_${request.chatId}_${Date.now()}` }
              ]
            ]
          }
        });
      }

      console.log(`🔔 Оператор уведомлен о сообщении в чате ${request.chatId}`);

    } catch (error) {
      console.error('❌ Ошибка уведомления оператора:', error);
    }
  }

  // Форматирование уведомления для оператора
  formatOperatorNotification(request) {
    return `📱 <b>Новое сообщение в чате</b>

💬 <b>Сообщение:</b> ${request.message}
👤 <b>Отправитель:</b> ${request.sender}
📅 <b>Время:</b> ${request.timestamp.toLocaleString('ru-RU')}
🏷️ <b>Чат ID:</b> ${request.chatId}

🤖 <b>ЛЛМ анализ:</b>
${request.llmResponse.text}

${request.llmResponse.suggestion ? `💡 <b>Предложение:</b> ${request.llmResponse.suggestion}` : ''}`;
  }

  // Одобрение ответа оператором
  async approveResponse(requestId, operatorId, customResponse = null) {
    try {
      const request = this.pendingRequests.get(requestId);
      if (!request) {
        throw new Error('Запрос не найден');
      }

      const responseText = customResponse || request.llmResponse.text;

      // Отправляем ответ в чат
      await this.bot.telegram.sendMessage(request.chatId, responseText, {
        parse_mode: 'HTML'
      });

      // Удаляем из ожидающих
      this.pendingRequests.delete(requestId);

      // Логируем в аудит
      await auditLog({
        entityType: 'chat_response',
        entityId: request.chatId,
        action: 'response_approved_and_sent',
        details: {
          chat_id: request.chatId,
          operator_id: operatorId,
          response_text: responseText,
          is_custom: !!customResponse
        }
      });

      console.log(`✅ Ответ одобрен оператором ${operatorId} и отправлен в чат ${request.chatId}`);
      return true;

    } catch (error) {
      console.error('❌ Ошибка одобрения ответа:', error);
      throw error;
    }
  }

  // Получение списка ожидающих запросов
  getPendingRequests() {
    return Array.from(this.pendingRequests.entries()).map(([id, request]) => ({
      id,
      ...request
    }));
  }

  // Сохранение чата в БД
  async saveChatToDatabase(chatId, chatTitle) {
    try {
      await db.query(`
        INSERT INTO monitored_chats (chat_id, chat_title, status, created_at)
        VALUES ($1, $2, 'active', NOW())
        ON CONFLICT (chat_id) DO UPDATE SET
          chat_title = EXCLUDED.chat_title,
          status = 'active',
          updated_at = NOW()
      `, [chatId, chatTitle]);

      console.log(`💾 Чат ${chatId} сохранен в БД`);
    } catch (error) {
      console.error('❌ Ошибка сохранения чата в БД:', error);
    }
  }

  // Получение статистики по чатам
  async getChatStats() {
    try {
      const result = await db.query(`
        SELECT 
          COUNT(*) as total_chats,
          COUNT(CASE WHEN status = 'active' THEN 1 END) as active_chats,
          COUNT(CASE WHEN status = 'inactive' THEN 1 END) as inactive_chats
        FROM monitored_chats
      `);

      return {
        totalChats: result.rows[0]?.total_chats || 0,
        activeChats: result.rows[0]?.active_chats || 0,
        inactiveChats: result.rows[0]?.inactive_chats || 0,
        pendingRequests: this.pendingRequests.size
      };
    } catch (error) {
      console.error('❌ Ошибка получения статистики чатов:', error);
      return {
        totalChats: 0,
        activeChats: 0,
        inactiveChats: 0,
        pendingRequests: this.pendingRequests.size
      };
    }
  }
}
