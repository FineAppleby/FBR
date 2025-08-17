// Шаблоны сообщений для FBR системы

export const messageTemplates = {
  // Сообщения для клиентов
  client: {
    welcome: `🎉 Добро пожаловать в FBR!

Я помогу вам создать заявку на международный платеж. 
Давайте начнем с основных деталей.

📝 Для создания заявки используйте команду /start

💡 Доступные команды:
/start - Создать новую заявку
/status - Проверить статус заявки
/help - Получить помощь`,

    requestCreated: (requestId, category) => `✅ Заявка #${requestId} успешно создана!

📋 Категория: ${category}
📅 Дата создания: ${new Date().toLocaleDateString('ru-RU')}

⏳ Статус: На модерации

Наш оператор проверит заявку и свяжется с вами для уточнения деталей.
Ожидайте уведомления!`,

    requestApproved: (requestId) => `🎉 Заявка #${requestId} одобрена!

✅ Статус: Одобрена
📤 Отправлена исполнителям

Исполнители изучают вашу заявку и скоро предложат свои условия.
Ожидайте предложений!`,

    requestRejected: (requestId, reason) => `❌ Заявка #${requestId} отклонена

Причина: ${reason || 'Не указана'}

💡 Что делать:
• Проверьте указанную информацию
• Исправьте ошибки
• Создайте новую заявку командой /start

Если у вас есть вопросы, свяжитесь с оператором.`,

    requestRework: (requestId, details) => `🔄 Заявка #${requestId} требует доработки

📝 Что нужно исправить:
${details || 'Дополнительные детали не указаны'}

💡 После исправления:
• Отправьте обновленную информацию
• Или создайте новую заявку командой /start`,

    executorAssigned: (requestId, executorName) => `👷 Исполнитель назначен!

Заявка #${requestId}
Исполнитель: ${executorName}

Теперь вы можете общаться напрямую с исполнителем.
Все сообщения будут пересылаться автоматически.`,

    offerReceived: (requestId, rate, fee, executorName) => `💰 Получено предложение!

Заявка #${requestId}
Исполнитель: ${executorName}
💱 Курс: ${rate}
💸 Комиссия: ${fee}

🤝 Принять предложение: /accept ${requestId}
❌ Отклонить: /decline ${requestId}
❓ Задать вопрос: /ask ${requestId}`
  },

  // Сообщения для исполнителей
  executor: {
    welcome: `👷 Добро пожаловать, исполнитель!

Я буду присылать вам заявки по вашим специализациям.
Вы можете брать их в работу или делать предложения.

💡 Доступные команды:
/iam <навыки> - Зарегистрировать навыки
/offers - Мои предложения
/status - Статус заявок
/help - Получить помощь`,

    skillsRegistered: (skills) => `✅ Навыки зарегистрированы!

🎯 Ваши специализации: ${skills}

Теперь вы будете получать заявки по этим направлениям.
Ожидайте уведомлений!`,

    newRequest: (requestId, title, category, description, amount, currency) => `🆕 Новая заявка #${requestId}

📋 ${title}
🏷️ Категория: ${category}
📝 Описание: ${description}
💰 Сумма: ${amount} ${currency}

🤝 Действия:
[Взять в работу] [Задать вопрос] [Отклонить]

Используйте inline кнопки для ответа.`,

    requestTaken: (requestId) => `✅ Заявка #${requestId} взята в работу!

🔒 Статус: В работе
⏰ Время взятия: ${new Date().toLocaleTimeString('ru-RU')}

Теперь вы можете общаться с клиентом напрямую.
Все сообщения будут пересылаться автоматически.`,

    offerSubmitted: (requestId, rate, fee) => `💼 Предложение отправлено!

Заявка #${requestId}
💱 Курс: ${rate}
💸 Комиссия: ${fee}

⏳ Статус: На рассмотрении

Клиент получит ваше предложение и сможет принять или отклонить его.
Ожидайте ответа!`,

    offerAccepted: (requestId) => `🎉 Предложение принято!

Заявка #${requestId}
✅ Статус: Принято клиентом

Теперь вы можете приступать к исполнению.
Свяжитесь с клиентом для уточнения деталей.`,

    offerRejected: (requestId, reason) => `❌ Предложение отклонено

Заявка #${requestId}
Причина: ${reason || 'Не указана'}

💡 Возможные действия:
• Сделать новое предложение с другими условиями
• Задать вопрос клиенту
• Отказаться от заявки`
  },

  // Сообщения для операторов
  operator: {
    newRequestNotification: (requestId, clientName, category) => `🆕 Новая заявка требует модерации!

ID: #${requestId}
👤 Клиент: ${clientName}
🏷️ Категория: ${category}
⏰ Время: ${new Date().toLocaleTimeString('ru-RU')}

Действия:
• Просмотреть детали
• Одобрить/отклонить
• Запросить дополнительную информацию`,

    requestModerated: (requestId, action, note) => `📝 Заявка #${requestId} ${action}

${note ? `📝 Комментарий: ${note}` : ''}
👤 Оператор: ${new Date().toLocaleTimeString('ru-RU')}`,

    executorMatch: (requestId, executorName, skills) => `🎯 Найден подходящий исполнитель!

Заявка #${requestId}
👷 Исполнитель: ${executorName}
🎯 Навыки: ${skills}

Заявка отправлена исполнителю для рассмотрения.`
  },

  // Системные сообщения
  system: {
    error: (message) => `❌ Ошибка: ${message}

Попробуйте еще раз или обратитесь к оператору.`,

    invalidCommand: `❓ Неизвестная команда

💡 Доступные команды:
/start - Создать заявку
/iam - Зарегистрировать навыки
/offer - Сделать предложение
/help - Получить помощь`,

    maintenance: `🔧 Система на техническом обслуживании

Попробуйте позже или обратитесь к оператору.
Приносим извинения за неудобства.`,

    rateLimit: `⏰ Слишком много запросов

Подождите немного и попробуйте снова.
Это защита от спама.`
  },

  // Шаблоны для уведомлений
  notifications: {
    requestStatusChanged: (requestId, oldStatus, newStatus) => 
      `🔄 Статус заявки #${requestId} изменен: ${oldStatus} → ${newStatus}`,

    newMessage: (requestId, sender, preview) => 
      `💬 Новое сообщение в заявке #${requestId}
👤 От: ${sender}
📝 ${preview}`,

    paymentCreated: (requestId, amount, currency) => 
      `💳 Создан платеж для заявки #${requestId}
💰 Сумма: ${amount} ${currency}`,

    paymentStatusChanged: (requestId, newStatus) => 
      `🔄 Статус платежа #${requestId}: ${newStatus}`
  }
};

// Функции для форматирования сообщений
export const formatMessage = (template, data = {}) => {
  let message = template;
  
  // Заменяем плейсхолдеры на данные
  Object.keys(data).forEach(key => {
    const placeholder = new RegExp(`\\$\\{${key}\\}`, 'g');
    message = message.replace(placeholder, data[key]);
  });
  
  return message;
};

// Функция для создания inline клавиатуры
export const createInlineKeyboard = (buttons) => {
  return {
    inline_keyboard: buttons.map(row => 
      row.map(btn => ({
        text: btn.text,
        callback_data: btn.callback_data
      }))
    )
  };
};

// Стандартные кнопки для заявок
export const requestButtons = (requestId) => [
  [
    { text: '✅ Взять в работу', callback_data: `take:${requestId}` },
    { text: '❓ Задать вопрос', callback_data: `ask:${requestId}` }
  ],
  [
    { text: '❌ Отклонить', callback_data: `decline:${requestId}` },
    { text: '💰 Сделать предложение', callback_data: `offer:${requestId}` }
  ]
];

// Кнопки для предложений
export const offerButtons = (offerId) => [
  [
    { text: '✅ Принять', callback_data: `accept_offer:${offerId}` },
    { text: '❌ Отклонить', callback_data: `reject_offer:${offerId}` }
  ],
  [
    { text: '❓ Задать вопрос', callback_data: `ask_offer:${offerId}` }
  ]
];
