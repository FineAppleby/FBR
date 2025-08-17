// Модуль интеграции с ЛЛМ для FBR
import { db } from '../db/pool.js';
import { auditLog } from './audit.js';
import { messageTemplates } from '../templates/messages.js';

export class LLMIntegration {
  constructor(bot, operatorTerminal) {
    this.bot = bot;
    this.operatorTerminal = operatorTerminal;
    this.apiKey = process.env.LLM_API_KEY;
    this.apiUrl = process.env.LLM_API_URL || 'https://api.openai.com/v1/chat/completions';
    this.model = process.env.LLM_MODEL || 'gpt-4';
    this.pendingResponses = new Map(); // ID чата -> варианты ответов
  }

  // Анализ входящего сообщения и генерация вариантов ответа
  async analyzeMessageAndGenerateResponses(chatId, message, context = {}) {
    try {
      console.log(`🤖 Анализируем сообщение в чате ${chatId}`);
      
      // Получаем контекст чата
      const chatContext = await this.getChatContext(chatId, context);
      
      // Генерируем варианты ответов через ЛЛМ
      const responseOptions = await this.generateResponseOptions(message, chatContext);
      
      // Сохраняем варианты для модерации
      this.pendingResponses.set(chatId, {
        message,
        context: chatContext,
        options: responseOptions,
        timestamp: Date.now()
      });

      // Уведомляем операторов о необходимости модерации
      await this.notifyOperators(chatId, message, responseOptions);
      
      // Логируем в аудит
      await auditLog({
        entityType: 'llm_analysis',
        entityId: chatId,
        action: 'response_options_generated',
        details: {
          chat_id: chatId,
          message_length: message.length,
          options_count: responseOptions.length,
          context: chatContext
        }
      });

      return responseOptions;

    } catch (error) {
      console.error('❌ Ошибка анализа сообщения ЛЛМ:', error);
      
      // В случае ошибки ЛЛМ, используем стандартные шаблоны
      return this.getFallbackResponses(message, context);
    }
  }

  // Генерация вариантов ответов через ЛЛМ
  async generateResponseOptions(message, context) {
    try {
      const prompt = this.buildPrompt(message, context);
      
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: this.model,
          messages: [
            {
              role: 'system',
              content: this.getSystemPrompt()
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          max_tokens: 1000,
          temperature: 0.7,
          n: 3 // Генерируем 3 варианта
        })
      });

      if (!response.ok) {
        throw new Error(`LLM API error: ${response.status}`);
      }

      const data = await response.json();
      const choices = data.choices || [];
      
      return choices.map((choice, index) => ({
        id: `option_${Date.now()}_${index}`,
        text: choice.message.content.trim(),
        confidence: choice.finish_reason === 'stop' ? 0.9 : 0.7,
        reasoning: this.extractReasoning(choice.message.content)
      }));

    } catch (error) {
      console.error('❌ Ошибка API ЛЛМ:', error);
      throw error;
    }
  }

  // Построение промпта для ЛЛМ
  buildPrompt(message, context) {
    let prompt = `Анализируй следующее сообщение клиента и предложи 3 варианта ответа:\n\n`;
    prompt += `Сообщение: "${message}"\n\n`;
    
    if (context.clientInfo) {
      prompt += `Информация о клиенте:\n`;
      prompt += `- Имя: ${context.clientInfo.name || 'Не указано'}\n`;
      prompt += `- История заявок: ${context.clientInfo.requestCount || 0}\n`;
      prompt += `- Статус: ${context.clientInfo.status || 'Активен'}\n\n`;
    }
    
    if (context.requestInfo) {
      prompt += `Информация о заявке:\n`;
      prompt += `- Тип: ${context.requestInfo.type || 'Не указано'}\n`;
      prompt += `- Сумма: ${context.requestInfo.amount || 'Не указано'}\n`;
      prompt += `- Статус: ${context.requestInfo.status || 'Не указано'}\n\n`;
    }
    
    prompt += `Требования к ответам:\n`;
    prompt += `1. Отвечай от первого лица как представитель FBR\n`;
    prompt += `2. Будь вежливым и профессиональным\n`;
    prompt += `3. Предложи конкретные решения\n`;
    prompt += `4. Учти контекст и историю клиента\n`;
    prompt += `5. Каждый вариант должен быть уникальным по подходу\n\n`;
    prompt += `Сгенерируй 3 варианта ответа в формате:\n`;
    prompt += `Вариант 1: [текст ответа]\n`;
    prompt += `Вариант 2: [текст ответа]\n`;
    prompt += `Вариант 3: [текст ответа]\n`;
    
    return prompt;
  }

  // Системный промпт для ЛЛМ
  getSystemPrompt() {
    return `Ты - AI-ассистент финансовой компании FBR, специализирующейся на международных платежах, обмене валют и финансовых услугах.

Твоя роль:
- Анализировать запросы клиентов
- Генерировать вежливые и профессиональные ответы
- Предлагать конкретные решения
- Поддерживать высокий уровень сервиса

Стиль общения:
- Вежливый и дружелюбный
- Профессиональный, но не формальный
- Конкретный и полезный
- От первого лица как представитель FBR

Важные принципы:
- Мы являемся гарантом сделки
- Размораживаем деньги только после подтверждения клиентом
- Не подтверждаем сделки без получения средств
- Всегда проверяем детали перед выполнением

Формат ответов:
- Краткий и по делу
- С конкретными предложениями
- С указанием следующих шагов
- С возможностью уточнения деталей`;
  }

  // Извлечение логики из ответа ЛЛМ
  extractReasoning(text) {
    // Простая логика извлечения обоснования
    if (text.includes('потому что') || text.includes('так как')) {
      return 'Ответ содержит обоснование';
    }
    if (text.includes('рекомендую') || text.includes('предлагаю')) {
      return 'Ответ содержит рекомендации';
    }
    return 'Стандартный ответ';
  }

  // Получение контекста чата
  async getChatContext(chatId, additionalContext = {}) {
    try {
      const context = { ...additionalContext };
      
      // Получаем информацию о клиенте
      const clientQuery = `
        SELECT c.id, c.name, c.created_at,
               COUNT(r.id) as request_count,
               MAX(r.created_at) as last_request_date
        FROM clients c
        LEFT JOIN requests r ON c.id = r.client_id
        WHERE c.tg_user_id = $1
        GROUP BY c.id, c.name, c.created_at
      `;
      
      const clientResult = await db.query(clientQuery, [chatId]);
      if (clientResult.rows.length > 0) {
        const client = clientResult.rows[0];
        context.clientInfo = {
          id: client.id,
          name: client.name,
          requestCount: parseInt(client.request_count),
          status: client.last_request_date ? 'Активен' : 'Новый',
          lastRequest: client.last_request_date
        };
      }
      
      // Получаем активные заявки клиента
      if (context.clientInfo) {
        const requestsQuery = `
          SELECT r.id, r.title, r.budget, r.currency, r.status, r.created_at
          FROM requests r
          WHERE r.client_id = $1 AND r.status NOT IN ('completed', 'cancelled')
          ORDER BY r.created_at DESC
          LIMIT 3
        `;
        
        const requestsResult = await db.query(requestsQuery, [context.clientInfo.id]);
        context.activeRequests = requestsResult.rows;
        
        if (requestsResult.rows.length > 0) {
          context.requestInfo = {
            type: requestsResult.rows[0].title,
            amount: requestsResult.rows[0].budget,
            currency: requestsResult.rows[0].currency,
            status: requestsResult.rows[0].status
          };
        }
      }
      
      return context;
      
    } catch (error) {
      console.error('❌ Ошибка получения контекста чата:', error);
      return additionalContext;
    }
  }

  // Уведомление операторов о необходимости модерации
  async notifyOperators(chatId, message, responseOptions) {
    try {
      // Уведомляем через терминал оператора
      if (this.operatorTerminal) {
        this.operatorTerminal.notifyLLMModeration(chatId, message, responseOptions);
      }
      
      // Можно также отправить уведомление в специальный канал операторов
      console.log(`🔔 Операторы уведомлены о необходимости модерации чата ${chatId}`);
      
    } catch (error) {
      console.error('❌ Ошибка уведомления операторов:', error);
    }
  }

  // Получение вариантов ответов для модерации
  getPendingResponses(chatId) {
    return this.pendingResponses.get(chatId);
  }

  // Выбор варианта ответа оператором
  async approveResponse(chatId, optionId, operatorId) {
    try {
      const pending = this.pendingResponses.get(chatId);
      if (!pending) {
        throw new Error('Варианты ответов не найдены');
      }
      
      const selectedOption = pending.options.find(opt => opt.id === optionId);
      if (!selectedOption) {
        throw new Error('Выбранный вариант не найден');
      }
      
      // Отправляем выбранный ответ клиенту
      await this.sendApprovedResponse(chatId, selectedOption);
      
      // Удаляем из ожидающих
      this.pendingResponses.delete(chatId);
      
      // Логируем в аудит
      await auditLog({
        entityType: 'llm_response',
        entityId: chatId,
        action: 'response_approved_and_sent',
        details: {
          chat_id: chatId,
          option_id: optionId,
          operator_id: operatorId,
          response_text: selectedOption.text,
          confidence: selectedOption.confidence
        }
      });
      
      console.log(`✅ Ответ одобрен оператором ${operatorId} и отправлен в чат ${chatId}`);
      return true;
      
    } catch (error) {
      console.error('❌ Ошибка одобрения ответа:', error);
      throw error;
    }
  }

  // Отправка одобренного ответа клиенту
  async sendApprovedResponse(chatId, responseOption) {
    try {
      await this.bot.telegram.sendMessage(chatId, responseOption.text, {
        parse_mode: 'HTML'
      });
      
      console.log(`📤 Ответ отправлен в чат ${chatId}`);
      
    } catch (error) {
      console.error('❌ Ошибка отправки ответа:', error);
      throw error;
    }
  }

  // Отклонение всех вариантов и запрос нового
  async rejectAllOptions(chatId, operatorId, reason = '') {
    try {
      const pending = this.pendingResponses.get(chatId);
      if (!pending) {
        throw new Error('Варианты ответов не найдены');
      }
      
      // Логируем отклонение
      await auditLog({
        entityType: 'llm_response',
        entityId: chatId,
        action: 'response_options_rejected',
        details: {
          chat_id: chatId,
          operator_id: operatorId,
          reason: reason || 'Оператор отклонил все варианты',
          options_count: pending.options.length
        }
      });
      
      // Удаляем из ожидающих
      this.pendingResponses.delete(chatId);
      
      console.log(`❌ Все варианты ответов отклонены оператором ${operatorId} для чата ${chatId}`);
      return true;
      
    } catch (error) {
      console.error('❌ Ошибка отклонения вариантов:', error);
      throw error;
    }
  }

  // Ручное редактирование ответа оператором
  async editAndSendResponse(chatId, customText, operatorId) {
    try {
      // Отправляем отредактированный ответ
      await this.sendApprovedResponse(chatId, { text: customText });
      
      // Удаляем из ожидающих
      this.pendingResponses.delete(chatId);
      
      // Логируем в аудит
      await auditLog({
        entityType: 'llm_response',
        entityId: chatId,
        action: 'response_manually_edited_and_sent',
        details: {
          chat_id: chatId,
          operator_id: operatorId,
          response_text: customText,
          is_manual: true
        }
      });
      
      console.log(`✏️ Отредактированный ответ отправлен оператором ${operatorId} в чат ${chatId}`);
      return true;
      
    } catch (error) {
      console.error('❌ Ошибка отправки отредактированного ответа:', error);
      throw error;
    }
  }

  // Резервные ответы при ошибке ЛЛМ
  getFallbackResponses(message, context) {
    const fallbacks = [
      {
        id: 'fallback_1',
        text: 'Спасибо за ваше сообщение! Я передам его нашему специалисту для детального рассмотрения. В ближайшее время мы свяжемся с вами для уточнения деталей.',
        confidence: 0.8,
        reasoning: 'Стандартный ответ при ошибке ЛЛМ'
      },
      {
        id: 'fallback_2',
        text: 'Понял ваш запрос. Давайте уточним детали для более точного ответа. Можете описать подробнее, что именно вас интересует?',
        confidence: 0.7,
        reasoning: 'Запрос уточнения деталей'
      },
      {
        id: 'fallback_3',
        text: 'Благодарю за обращение! Наш специалист изучит вашу заявку и предложит оптимальное решение. Ожидайте обратной связи в течение часа.',
        confidence: 0.6,
        reasoning: 'Обещание обратной связи'
      }
    ];
    
    return fallbacks;
  }

  // Получение статистики использования ЛЛМ
  async getLLMStats() {
    try {
      const query = `
        SELECT 
          COUNT(*) as total_analyses,
          COUNT(CASE WHEN action = 'response_approved_and_sent' THEN 1 END) as approved_responses,
          COUNT(CASE WHEN action = 'response_options_rejected' THEN 1 END) as rejected_responses,
          COUNT(CASE WHEN action = 'response_manually_edited_and_sent' THEN 1 END) as edited_responses
        FROM audit_logs 
        WHERE entity_type = 'llm_response'
          AND created_at >= NOW() - INTERVAL '24 hours'
      `;
      
      const result = await db.query(query);
      return result.rows[0] || {
        total_analyses: 0,
        approved_responses: 0,
        rejected_responses: 0,
        edited_responses: 0
      };
      
    } catch (error) {
      console.error('❌ Ошибка получения статистики ЛЛМ:', error);
      return {
        total_analyses: 0,
        approved_responses: 0,
        rejected_responses: 0,
        edited_responses: 0
      };
    }
  }

  // Очистка старых ожидающих ответов
  cleanupOldResponses() {
    const now = Date.now();
    const maxAge = 30 * 60 * 1000; // 30 минут
    
    for (const [chatId, pending] of this.pendingResponses.entries()) {
      if (now - pending.timestamp > maxAge) {
        this.pendingResponses.delete(chatId);
        console.log(`🧹 Очищен старый ожидающий ответ для чата ${chatId}`);
      }
    }
  }
}
