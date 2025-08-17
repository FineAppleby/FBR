#!/usr/bin/env node

import readline from 'readline';
import { db } from '../db/pool.js';
import { auditLog } from '../core/audit.js';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

class OperatorInterface {
  constructor() {
    this.currentRequest = null;
    this.currentChat = null;
  }

  async start() {
    console.clear();
    this.showHeader();
    await this.showMainMenu();
  }

  showHeader() {
    console.log('🤖 FBR Operator Terminal');
    console.log('Система управления заявками и платежами\n');
  }

  async showMainMenu() {
    console.log('📋 Главное меню:');
    console.log('1. 📊 Показать все заявки');
    console.log('2. 🔍 Найти заявку по ID');
    console.log('3. 💬 Подключиться к чату заявки');
    console.log('4. 📝 Модерировать заявку');
    console.log('5. 💰 Управление платежами');
    console.log('6. 📈 Статистика');
    console.log('0. 🚪 Выход');

    const choice = await this.askQuestion('\nВыберите действие (0-6): ');
    
    switch (choice) {
      case '1': await this.showAllRequests(); break;
      case '2': await this.findRequestById(); break;
      case '3': await this.connectToRequestChat(); break;
      case '4': await this.moderateRequest(); break;
      case '5': await this.managePayments(); break;
      case '6': await this.showStatistics(); break;
      case '0': this.exit(); break;
      default: 
        console.log('❌ Неверный выбор');
        await this.showMainMenu();
    }
  }

  async showAllRequests() {
    console.log('\n📊 Все заявки:');
    
    try {
      const { rows } = await db.query(`
        SELECT 
          r.id, r.title, r.category, r.status, r.created_at,
          c.name as client_name,
          e.name as executor_name
        FROM requests r
        LEFT JOIN clients c ON c.id = r.client_id
        LEFT JOIN executors e ON e.id = r.assigned_executor_id
        ORDER BY r.created_at DESC
        LIMIT 20
      `);

      if (rows.length === 0) {
        console.log('📭 Заявок пока нет');
      } else {
        rows.forEach((req, index) => {
          console.log(`\n${index + 1}. ID: ${req.id}`);
          console.log(`   Заголовок: ${req.title}`);
          console.log(`   Категория: ${req.category}`);
          console.log(`   Статус: ${req.status}`);
          console.log(`   Клиент: ${req.client_name || 'Не указан'}`);
          console.log(`   Исполнитель: ${req.executor_name || 'Не назначен'}`);
          console.log(`   Создана: ${new Date(req.created_at).toLocaleString('ru-RU')}`);
        });
      }
    } catch (error) {
      console.log(`❌ Ошибка: ${error.message}`);
    }

    await this.askQuestion('\nНажмите Enter для возврата в меню...');
    await this.showMainMenu();
  }

  async findRequestById() {
    const id = await this.askQuestion('\nВведите ID заявки: ');
    
    try {
      const { rows } = await db.query(`
        SELECT 
          r.*, c.name as client_name, c.tg_user_id as client_tg_id,
          e.name as executor_name, e.tg_user_id as executor_tg_id
        FROM requests r
        LEFT JOIN clients c ON c.id = r.client_id
        LEFT JOIN executors e ON e.id = r.assigned_executor_id
        WHERE r.id = $1
      `, [parseInt(id)]);

      if (rows.length === 0) {
        console.log(`❌ Заявка с ID ${id} не найдена`);
      } else {
        const req = rows[0];
        this.showRequestDetails(req);
        this.currentRequest = req;
      }
    } catch (error) {
      console.log(`❌ Ошибка: ${error.message}`);
    }

    await this.askQuestion('\nНажмите Enter для возврата в меню...');
    await this.showMainMenu();
  }

  showRequestDetails(req) {
    console.log(`\n📋 Детали заявки #${req.id}:`);
    console.log(`Заголовок: ${req.title}`);
    console.log(`Описание: ${req.description}`);
    console.log(`Категория: ${req.category}`);
    console.log(`Статус: ${req.status}`);
    console.log(`Клиент: ${req.client_name} (TG: ${req.client_tg_id})`);
    console.log(`Исполнитель: ${req.executor_name || 'Не назначен'} ${req.executor_tg_id ? `(TG: ${req.executor_tg_id})` : ''}`);
    console.log(`Создана: ${new Date(req.created_at).toLocaleString('ru-RU')}`);
  }

  async findRequestById() {
    const id = await this.askQuestion('\nВведите ID заявки: ');
    
    try {
      const { rows } = await db.query(`
        SELECT 
          r.*, c.name as client_name, c.tg_user_id as client_tg_id,
          e.name as executor_name, e.tg_user_id as executor_tg_id,
          pd.*
        FROM requests r
        LEFT JOIN clients c ON c.id = r.client_id
        LEFT JOIN executors e ON e.id = r.assigned_executor_id
        LEFT JOIN payment_details pd ON pd.request_id = r.id
        WHERE r.id = $1
      `, [parseInt(id)]);

      if (rows.length === 0) {
        console.log(`❌ Заявка с ID ${id} не найдена`);
      } else {
        const req = rows[0];
        this.showRequestDetails(req);
        this.currentRequest = req;
      }
    } catch (error) {
      console.log(`❌ Ошибка: ${error.message}`);
    }

    await this.askQuestion('\nНажмите Enter для возврата в меню...');
    await this.showMainMenu();
  }

  showRequestDetails(req) {
    console.log('\n📋 Детали заявки #${req.id}:');
    console.log(`Заголовок: ${req.title}`);
    console.log(`Описание: ${req.description}`);
    console.log(`Категория: ${req.category}`);
    console.log(`Статус: ${req.status}`);
    console.log(`Клиент: ${req.client_name} (TG: ${req.client_tg_id})`);
    console.log(`Исполнитель: ${req.executor_name || 'Не назначен'} ${req.executor_tg_id ? `(TG: ${req.executor_tg_id})` : ''}`);
    
    if (req.amount) {
      console.log(`Сумма: ${req.amount} ${req.source_currency}`);
      console.log(`Валюта назначения: ${req.target_currency}`);
      console.log(`Страна отправителя: ${req.origin_country}`);
      console.log(`Страна получателя: ${req.destination_country}`);
    }
    
    console.log(`Создана: ${new Date(req.created_at).toLocaleString('ru-RU')}`);
  }

  async connectToRequestChat() {
    if (!this.currentRequest) {
      console.log('❌ Сначала выберите заявку');
      await this.showMainMenu();
      return;
    }

    console.log(`\n💬 Чат заявки #${this.currentRequest.id}`);
    console.log('Отправляйте сообщения. Для выхода введите /exit');
    
    this.currentChat = true;
    
    // Показать историю сообщений
    await this.showChatHistory(this.currentRequest.id);
    
    // Начать чат
    await this.startChat(this.currentRequest.id);
  }

  async showChatHistory(requestId) {
    try {
      const { rows } = await db.query(`
        SELECT sender_role, text, created_at
        FROM request_messages 
        WHERE request_id = $1 
        ORDER BY created_at ASC
      `, [requestId]);

      if (rows.length > 0) {
        console.log('\n📜 История сообщений:');
        rows.forEach(msg => {
          const role = msg.sender_role === 'client' ? '👤 Клиент' : 
                      msg.sender_role === 'executor' ? '👷 Исполнитель' : '🤖 Система';
          const time = new Date(msg.created_at).toLocaleTimeString('ru-RU');
          console.log(`${time} ${role}: ${msg.text}`);
        });
      }
    } catch (error) {
      console.log(`❌ Ошибка загрузки истории: ${error.message}`);
    }
  }

  async startChat(requestId) {
    const askMessage = async () => {
      const message = await this.askQuestion('\n💬 Ваше сообщение: ');
      
      if (message === '/exit') {
        this.currentChat = false;
        console.log('👋 Чат завершен');
        await this.showMainMenu();
        return;
      }

      if (message.trim()) {
        // Сохранить сообщение оператора
        try {
          await db.query(`
            INSERT INTO request_messages (request_id, sender_role, text, created_at)
            VALUES ($1, $2, $3, now())
          `, [requestId, 'operator', message]);

          // Логировать в аудит
          await auditLog({
            entityType: 'request',
            entityId: requestId,
            eventType: 'operator_message',
            data: { message, operator: 'terminal' }
          });

          console.log(`✅ Сообщение отправлено: ${message}`);
        } catch (error) {
          console.log(`❌ Ошибка отправки: ${error.message}`);
        }
      }

      if (this.currentChat) {
        await askMessage();
      }
    };

    await askMessage();
  }

  async moderateRequest() {
    if (!this.currentRequest) {
      console.log('❌ Сначала выберите заявку');
      await this.showMainMenu();
      return;
    }

    console.log(`\n📝 Модерация заявки #${this.currentRequest.id}`);
    console.log('1. ✅ Одобрить');
    console.log('2. ❌ Отклонить');
    console.log('3. ⏸️ Приостановить');
    console.log('4. 🔄 Вернуть на доработку');
    console.log('0. ↩️ Назад');

    const choice = await this.askQuestion('\nВыберите действие: ');
    
    if (choice === '0') {
      await this.showMainMenu();
      return;
    }

    const actions = {
      '1': { action: 'approve', name: 'одобрена' },
      '2': { action: 'reject', name: 'отклонена' },
      '3': { action: 'hold', name: 'приостановлена' },
      '4': { action: 'rework', name: 'возвращена на доработку' }
    };

    if (actions[choice]) {
      const note = await this.askQuestion('Комментарий (необязательно): ');
      
      try {
        // Обновить статус заявки
        await db.query(
          'UPDATE requests SET status = $1 WHERE id = $2',
          [actions[choice].action, this.currentRequest.id]
        );

        // Записать в лог модерации
        await db.query(`
          INSERT INTO request_moderations (request_id, action, note, actor, created_at)
          VALUES ($1, $2, $3, $4, now())
        `, [this.currentRequest.id, actions[choice].action, note, 'terminal_operator']);

        // Логировать в аудит
        await auditLog({
          entityType: 'request',
          entityId: this.currentRequest.id,
          eventType: 'moderated',
          data: { action: actions[choice].action, note, operator: 'terminal' }
        });

        console.log(`✅ Заявка ${actions[choice].name}`);
      } catch (error) {
        console.log(`❌ Ошибка: ${error.message}`);
      }
    }

    await this.askQuestion('\nНажмите Enter для возврата в меню...');
    await this.showMainMenu();
  }

  async managePayments() {
    console.log('\n💰 Управление платежами:');
    console.log('1. 📊 Список платежей');
    console.log('2. 💳 Создать платеж');
    console.log('3. 📈 Статусы платежей');
    console.log('0. ↩️ Назад');

    const choice = await this.askQuestion('\nВыберите действие: ');
    
    switch (choice) {
      case '1': await this.showPaymentsList(); break;
      case '2': await this.createPayment(); break;
      case '3': await this.showPaymentStatuses(); break;
      case '0': await this.showMainMenu(); break;
      default: 
        console.log('❌ Неверный выбор');
        await this.managePayments();
    }
  }

  async showPaymentsList() {
    try {
      const { rows } = await db.query(`
        SELECT p.*, r.title, e.name as executor_name
        FROM payments p
        JOIN requests r ON r.id = p.request_id
        LEFT JOIN executors e ON e.id = p.executor_id
        ORDER BY p.initiated_at DESC
        LIMIT 20
      `);

      if (rows.length === 0) {
        console.log('📭 Платежей пока нет');
      } else {
        rows.forEach((payment, index) => {
          console.log(`\n${index + 1}. ID: ${payment.id}`);
          console.log(`   Заявка: ${payment.title}`);
          console.log(`   Статус: ${payment.status}`);
          console.log(`   Сумма: ${payment.amount_source} ${payment.source_currency} → ${payment.amount_target} ${payment.target_currency}`);
          console.log(`   Исполнитель: ${payment.executor_name || 'Не назначен'}`);
          console.log(`   Создан: ${new Date(payment.initiated_at).toLocaleString('ru-RU')}`);
        });
      }
    } catch (error) {
      console.log(`❌ Ошибка: ${error.message}`);
    }

    await this.askQuestion('\nНажмите Enter для возврата...');
    await this.managePayments();
  }

  async createPayment() {
    if (!this.currentRequest) {
      console.log('❌ Сначала выберите заявку');
      await this.managePayments();
      return;
    }

    console.log(`\n💳 Создание платежа для заявки #${this.currentRequest.id}`);
    
    const amount = await this.askQuestion('Сумма в исходной валюте: ');
    const targetAmount = await this.askQuestion('Сумма в целевой валюте: ');
    const rate = await this.askQuestion('Курс обмена: ');
    const fee = await this.askQuestion('Комиссия: ');

    try {
      const { rows } = await db.query(`
        INSERT INTO payments (
          request_id, amount_source, amount_target, source_currency, target_currency,
          applied_rate, fee_amount, status, initiated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
        RETURNING id
      `, [
        this.currentRequest.id,
        parseFloat(amount),
        parseFloat(targetAmount),
        this.currentRequest.source_currency || 'RUB',
        this.currentRequest.target_currency || 'USD',
        parseFloat(rate),
        parseFloat(fee),
        'initiated'
      ]);

      console.log(`✅ Платеж создан с ID: ${rows[0].id}`);
    } catch (error) {
      console.log(`❌ Ошибка: ${error.message}`);
    }

    await this.askQuestion('\nНажмите Enter для возврата...');
    await this.managePayments();
  }

  async showPaymentStatuses() {
    console.log('\n📈 Статусы платежей:');
    console.log('initiated - Инициирован');
    console.log('pre_funding - Предфинансирование');
    console.log('funded - Финансирован');
    console.log('in_settlement - В процессе расчетов');
    console.log('settled - Завершен');
    console.log('failed - Ошибка');
    console.log('cancelled - Отменен');

    await this.askQuestion('\nНажмите Enter для возврата...');
    await this.managePayments();
  }

  async showStatistics() {
    console.log('\n📈 Статистика системы:');
    
    try {
      // Общее количество заявок
      const { rows: reqStats } = await db.query(`
        SELECT 
          COUNT(*) as total,
          COUNT(CASE WHEN status = 'new' THEN 1 END) as new,
          COUNT(CASE WHEN status = 'in_progress' THEN 1 END) as in_progress,
          COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed
        FROM requests
      `);

      // Общее количество платежей
      const { rows: payStats } = await db.query(`
        SELECT 
          COUNT(*) as total,
          COUNT(CASE WHEN status = 'settled' THEN 1 END) as settled,
          COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed
        FROM payments
      `);

      const req = reqStats[0];
      const pay = payStats[0];

      console.log('📋 Заявки:');
      console.log(`   Всего: ${req.total}`);
      console.log(`   Новых: ${req.new}`);
      console.log(`   В работе: ${req.in_progress}`);
      console.log(`   Завершено: ${req.completed}`);

      console.log(`\n💰 Платежи:`);
      console.log(`   Всего: ${pay.total}`);
      console.log(`   Завершено: ${pay.settled}`);
      console.log(`   Ошибок: ${pay.failed}`);

    } catch (error) {
      console.log(`❌ Ошибка загрузки статистики: ${error.message}`);
    }

    await this.askQuestion('\nНажмите Enter для возврата в меню...');
    await this.showMainMenu();
  }

  getStatusColor(status) {
    const colors = {
      'new': 'blue',
      'in_progress': 'yellow',
      'completed': 'green',
      'cancelled': 'red',
      'approve': 'green',
      'reject': 'red',
      'hold': 'yellow',
      'rework': 'orange'
    };
    return colors[status] || 'white';
  }

  getPaymentStatusColor(status) {
    const colors = {
      'initiated': 'blue',
      'pre_funding': 'yellow',
      'funded': 'cyan',
      'in_settlement': 'magenta',
      'settled': 'green',
      'failed': 'red',
      'cancelled': 'gray'
    };
    return colors[status] || 'white';
  }

  askQuestion(question) {
    return new Promise((resolve) => {
      rl.question(question, (answer) => {
        resolve(answer.trim());
      });
    });
  }

  exit() {
    console.log('\n👋 До свидания!');
    rl.close();
    process.exit(0);
  }
}

// Запуск интерфейса
const operator = new OperatorInterface();
operator.start().catch(console.error);
