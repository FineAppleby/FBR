# 📋 Шаблоны сообщений и форм FBR

## 🎯 Обзор

Система FBR использует централизованные шаблоны для всех сообщений, форм и уведомлений. Это обеспечивает единообразие и легкое управление текстами.

## 📁 Структура файлов

```
src/templates/
├── messages.js          # Основные шаблоны сообщений
├── forms.js            # Шаблоны форм и валидация
└── notifications.js    # Шаблоны уведомлений
```

## 💬 Шаблоны сообщений (`messages.js`)

### Для клиентов
- **welcome** - Приветственное сообщение
- **requestCreated** - Подтверждение создания заявки
- **requestApproved** - Уведомление об одобрении
- **requestRejected** - Уведомление об отклонении
- **requestRework** - Требование доработки
- **executorAssigned** - Назначение исполнителя
- **offerReceived** - Получение предложения

### Для исполнителей
- **welcome** - Приветствие исполнителя
- **skillsRegistered** - Подтверждение регистрации навыков
- **newRequest** - Новая заявка для рассмотрения
- **requestTaken** - Подтверждение взятия в работу
- **offerSubmitted** - Предложение отправлено
- **offerAccepted** - Предложение принято клиентом
- **offerRejected** - Предложение отклонено

### Для операторов
- **newRequestNotification** - Уведомление о новой заявке
- **requestModerated** - Результат модерации
- **executorMatch** - Найден подходящий исполнитель

### Системные
- **error** - Сообщения об ошибках
- **invalidCommand** - Неизвестная команда
- **maintenance** - Техническое обслуживание
- **rateLimit** - Превышение лимита запросов

## 📝 Шаблоны форм (`forms.js`)

### Форма создания заявки на платеж
**Шаги:**
1. **category** - Выбор категории (обмен валют, переводы, карты, etc.)
2. **amount** - Сумма платежа
3. **source_currency** - Исходная валюта
4. **target_currency** - Целевая валюта
5. **origin_country** - Страна отправителя
6. **destination_country** - Страна получателя
7. **sender_name** - Имя отправителя
8. **beneficiary_name** - Имя получателя
9. **purpose** - Назначение платежа
10. **urgency** - Срочность
11. **description** - Дополнительная информация

### Форма регистрации исполнителя
**Шаги:**
1. **name** - Имя исполнителя
2. **skills** - Специализации (множественный выбор)
3. **experience** - Опыт работы
4. **locations** - Рабочие регионы
5. **contact** - Контактная информация
6. **description** - О себе

### Форма создания предложения
**Шаги:**
1. **rate** - Курс обмена
2. **fee** - Комиссия в процентах
3. **settlement_time** - Время исполнения
4. **notes** - Дополнительные условия

## 🔔 Шаблоны уведомлений (`notifications.js`)

### Уведомления для оператора
- **newRequest** - Новая заявка требует модерации
- **requestRework** - Заявка требует доработки
- **newOffer** - Новое предложение от исполнителя

### Системные уведомления
- **error** - Ошибки системы
- **warning** - Предупреждения

## 🛠️ Функции-помощники

### `formatMessage(template, data)`
Форматирует шаблон, заменяя плейсхолдеры на данные.

```javascript
import { formatMessage } from './templates/messages.js';

const message = formatMessage(
  'Заявка #${id} создана для ${client}',
  { id: 123, client: 'Иван' }
);
// Результат: "Заявка #123 создана для Иван"
```

### `createInlineKeyboard(buttons)`
Создает inline клавиатуру для Telegram.

```javascript
import { createInlineKeyboard, requestButtons } from './templates/messages.js';

const keyboard = createInlineKeyboard(requestButtons(123));
```

### `formHelpers`
Вспомогательные функции для работы с формами:
- `getNextStep()` - Получить следующий шаг
- `getPrevStep()` - Получить предыдущий шаг
- `canProceed()` - Проверить возможность перехода
- `createSummary()` - Создать сводку по форме

## 🔧 Валидация

### Встроенные валидаторы
- **required** - Обязательное поле
- **email** - Формат email
- **phone** - Формат телефона
- **amount** - Сумма больше 0
- **percentage** - Процент от 0 до 100
- **countryCode** - Код страны из 2 букв

### Кастомная валидация
```javascript
{
  id: 'amount',
  question: '💰 Укажите сумму:',
  type: 'number',
  validation: (value) => {
    const num = parseFloat(value);
    return num > 0 ? null : 'Сумма должна быть больше 0';
  }
}
```

## 📱 Использование в боте

```javascript
import { messageTemplates, createInlineKeyboard } from './templates/messages.js';

// Отправка приветствия клиенту
bot.command('start', (ctx) => {
  ctx.reply(messageTemplates.client.welcome);
});

// Отправка заявки исполнителю с кнопками
bot.action(/new_request_(\d+)/, (ctx) => {
  const requestId = ctx.match[1];
  const keyboard = createInlineKeyboard(requestButtons(requestId));
  
  ctx.reply(
    messageTemplates.executor.newRequest(requestId, 'Заголовок', 'Категория', 'Описание', 1000, 'USD'),
    { reply_markup: keyboard }
  );
});
```

## 🎨 Кастомизация

### Добавление нового шаблона
```javascript
// В messages.js
export const messageTemplates = {
  client: {
    // ... существующие шаблоны
    customMessage: (param1, param2) => `Кастомное сообщение: ${param1} и ${param2}`
  }
};
```

### Добавление новой формы
```javascript
// В forms.js
export const formTemplates = {
  customForm: {
    steps: [
      {
        id: 'field1',
        question: 'Вопрос 1:',
        type: 'text',
        validation: validators.required
      }
    ],
    stepMessages: {
      start: 'Начинаем заполнение...',
      success: 'Готово!'
    }
  }
};
```

## 📊 Локализация

Все шаблоны готовы для локализации. Для добавления новых языков:

1. Создать файл `messages_ru.js`, `messages_en.js`
2. Экспортировать объект с переводами
3. Импортировать нужный язык в зависимости от пользователя

## 🔄 Обновление шаблонов

При изменении шаблонов:
1. Обновить соответствующий файл
2. Перезапустить бота (если используется nodemon)
3. Протестировать новые сообщения

## 📝 Лучшие практики

1. **Используйте эмодзи** для визуального разделения
2. **Краткость** - сообщения должны быть понятными
3. **Консистентность** - единый стиль во всех шаблонах
4. **Валидация** - всегда проверяйте пользовательский ввод
5. **Обработка ошибок** - понятные сообщения об ошибках

## 🚀 Следующие шаги

1. Интегрировать шаблоны в Telegram бота
2. Добавить обработку callback-кнопок
3. Реализовать пошаговые формы
4. Настроить уведомления для оператора
5. Добавить логирование всех действий
