// Шаблоны уведомлений для оператора и системы

export const notificationTemplates = {
  // Уведомления для оператора
  operator: {
    // Новые заявки
    newRequest: (requestId, clientName, category, amount, currency) => ({
      title: '🆕 Новая заявка требует модерации',
      message: `ID: #${requestId}\n👤 Клиент: ${clientName}\n🏷️ Категория: ${category}\n💰 Сумма: ${amount} ${currency}\n⏰ ${new Date().toLocaleTimeString('ru-RU')}`,
      priority: 'high',
      actions: [
        { text: '👁️ Просмотреть', action: 'view_request', data: { requestId } },
        { text: '✅ Одобрить', action: 'approve_request', data: { requestId } },
        { text: '❌ Отклонить', action: 'reject_request', data: { requestId } }
      ]
    }),

    // Заявки на доработке
    requestRework: (requestId, clientName, reason) => ({
      title: '🔄 Заявка требует доработки',
      message: `ID: #${requestId}\n👤 Клиент: ${clientName}\n📝 Причина: ${reason}\n⏰ ${new Date().toLocaleTimeString('ru-RU')}`,
      priority: 'medium',
      actions: [
        { text: '💬 Связаться с клиентом', action: 'contact_client', data: { requestId } },
        { text: '📋 Просмотреть детали', action: 'view_request', data: { requestId } }
      ]
    }),

    // Новые предложения от исполнителей
    newOffer: (requestId, executorName, rate, fee) => ({
      title: '💰 Новое предложение от исполнителя',
      message: `Заявка: #${requestId}\n👷 Исполнитель: ${executorName}\n💱 Курс: ${rate}\n💸 Комиссия: ${fee}%\n⏰ ${new Date().toLocaleTimeString('ru-RU')}`,
      priority: 'medium',
      actions: [
        { text: '👁️ Просмотреть предложение', action: 'view_offer', data: { requestId } },
        { text: '✅ Одобрить', action: 'approve_offer', data: { requestId } },
        { text: '❌ Отклонить', action: 'reject_offer', data: { requestId } }
      ]
    })
  },

  // Системные уведомления
  system: {
    // Ошибки системы
    error: (component, error, details) => ({
      title: `❌ Ошибка в системе: ${component}`,
      message: `Ошибка: ${error}\n${details ? `Детали: ${details}` : ''}\n⏰ ${new Date().toLocaleTimeString('ru-RU')}`,
      priority: 'critical',
      actions: [
        { text: '📋 Лог ошибки', action: 'view_error_log', data: { component, error } },
        { text: '🔄 Перезапустить', action: 'restart_component', data: { component } }
      ]
    }),

    // Предупреждения
    warning: (component, message) => ({
      title: `⚠️ Предупреждение: ${component}`,
      message: `${message}\n⏰ ${new Date().toLocaleTimeString('ru-RU')}`,
      priority: 'medium',
      actions: [
        { text: '👁️ Подробности', action: 'view_warning', data: { component } },
        { text: '✅ Понятно', action: 'acknowledge_warning', data: { component } }
      ]
    })
  }
};

// Функции для работы с уведомлениями
export const notificationHelpers = {
  // Создать уведомление
  createNotification: (template, data = {}) => {
    let notification = { ...template };
    
    // Заменяем плейсхолдеры
    if (typeof notification.message === 'string') {
      Object.keys(data).forEach(key => {
        const placeholder = new RegExp(`\\$\\{${key}\\}`, 'g');
        notification.message = notification.message.replace(placeholder, data[key]);
      });
    }
    
    // Добавляем timestamp
    notification.timestamp = new Date();
    notification.id = `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    return notification;
  },

  // Фильтровать уведомления по приоритету
  filterByPriority: (notifications, priority) => {
    const priorityOrder = { 'critical': 4, 'high': 3, 'medium': 2, 'low': 1 };
    return notifications.filter(n => priorityOrder[n.priority] >= priorityOrder[priority]);
  }
};

// Шаблоны для email уведомлений
export const emailTemplates = {
  // Приветственное письмо клиенту
  clientWelcome: (clientName) => ({
    subject: 'Добро пожаловать в FBR!',
    html: `
      <h2>🎉 Добро пожаловать, ${clientName}!</h2>
      <p>Вы успешно зарегистрировались в системе FBR для международных платежей.</p>
      <p>Теперь вы можете:</p>
      <ul>
        <li>Создавать заявки на платежи</li>
        <li>Отслеживать их статус</li>
        <li>Получать предложения от исполнителей</li>
        <li>Общаться с исполнителями напрямую</li>
      </ul>
      <p>Если у вас есть вопросы, обратитесь к нашему оператору.</p>
      <p>С уважением,<br>Команда FBR</p>
    `
  }),

  // Уведомление о новой заявке для оператора
  operatorNewRequest: (requestId, clientName, category, amount, currency) => ({
    subject: `Новая заявка #${requestId} требует модерации`,
    html: `
      <h2>🆕 Новая заявка #${requestId}</h2>
      <p><strong>Клиент:</strong> ${clientName}</p>
      <p><strong>Категория:</strong> ${category}</p>
      <p><strong>Сумма:</strong> ${amount} ${currency}</p>
      <p><strong>Время:</strong> ${new Date().toLocaleString('ru-RU')}</p>
      <p>Заявка ожидает вашей модерации.</p>
      <p><a href="/admin/requests/${requestId}">Просмотреть заявку</a></p>
    `
  }),

  // Уведомление о новом предложении для клиента
  clientNewOffer: (requestId, executorName, rate, fee) => ({
    subject: `Новое предложение по заявке #${requestId}`,
    html: `
      <h2>💰 Новое предложение</h2>
      <p><strong>Заявка:</strong> #${requestId}</p>
      <p><strong>Исполнитель:</strong> ${executorName}</p>
      <p><strong>Курс:</strong> ${rate}</p>
      <p><strong>Комиссия:</strong> ${fee}%</p>
      <p>Войдите в систему для принятия или отклонения предложения.</p>
    `
  })
};

// Шаблоны для SMS уведомлений
export const smsTemplates = {
  // Краткое уведомление о статусе
  statusUpdate: (requestId, status) => 
    `FBR: Заявка #${requestId} - ${status}`,

  // Уведомление о новом предложении
  newOffer: (requestId, executorName) => 
    `FBR: Новое предложение по заявке #${requestId} от ${executorName}`,

  // Уведомление о принятии предложения
  offerAccepted: (requestId) => 
    `FBR: Ваше предложение по заявке #${requestId} принято клиентом!`,

  // Системное уведомление
  systemAlert: (message) => 
    `FBR: ${message}`
};
