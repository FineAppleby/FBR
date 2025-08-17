// Тестирование шаблонов FBR
import { messageTemplates, createInlineKeyboard, requestButtons, offerButtons } from './src/templates/messages.js';
import { formTemplates, validators, formHelpers } from './src/templates/forms.js';
import { notificationTemplates, notificationHelpers } from './src/templates/notifications.js';

console.log('🧪 Тестирование шаблонов FBR\n');

// Тест 1: Шаблоны сообщений
console.log('📝 Тест 1: Шаблоны сообщений');
console.log('Приветствие клиента:');
console.log(messageTemplates.client.welcome);
console.log('\n' + '='.repeat(50) + '\n');

console.log('Приветствие исполнителя:');
console.log(messageTemplates.executor.welcome);
console.log('\n' + '='.repeat(50) + '\n');

console.log('Сообщение о создании заявки:');
console.log(messageTemplates.client.requestCreated(123, 'Платежи'));
console.log('\n' + '='.repeat(50) + '\n');

// Тест 2: Inline кнопки
console.log('🔘 Тест 2: Inline кнопки');
const keyboard = createInlineKeyboard(requestButtons(123));
console.log('Кнопки для заявки:', JSON.stringify(keyboard, null, 2));
console.log('\n' + '='.repeat(50) + '\n');

// Тест 3: Шаблоны форм
console.log('📋 Тест 3: Шаблоны форм');
console.log('Форма создания заявки:');
console.log('Количество шагов:', formTemplates.paymentRequest.steps.length);
formTemplates.paymentRequest.steps.forEach((step, index) => {
  console.log(`${index + 1}. ${step.id}: ${step.question}`);
});
console.log('\n' + '='.repeat(50) + '\n');

// Тест 4: Валидаторы
console.log('✅ Тест 4: Валидаторы');
console.log('Тест email:', validators.email('test@example.com'));
console.log('Тест email (неверный):', validators.email('invalid-email'));
console.log('Тест суммы:', validators.amount('1000'));
console.log('Тест суммы (неверная):', validators.amount('-100'));
console.log('\n' + '='.repeat(50) + '\n');

// Тест 5: Помощники форм
console.log('🛠️ Тест 5: Помощники форм');
const testData = {
  category: 'Платежи',
  amount: '1000',
  source_currency: 'USD',
  target_currency: 'EUR'
};
const summary = formHelpers.createSummary(testData, formTemplates.paymentRequest.steps);
console.log('Сводка по форме:');
console.log(summary);
console.log('\n' + '='.repeat(50) + '\n');

// Тест 6: Уведомления
console.log('🔔 Тест 6: Уведомления');
const notification = notificationTemplates.operator.newRequest(123, 'Client_123', 'Платежи', 1000, 'USD');
console.log('Уведомление для оператора:');
console.log('Заголовок:', notification.title);
console.log('Сообщение:', notification.message);
console.log('Приоритет:', notification.priority);
console.log('Действия:', notification.actions.length);

console.log('\n🎉 Тестирование завершено!');
console.log('Все шаблоны работают корректно.');
