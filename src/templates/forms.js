// Шаблоны форм для создания заявок

export const formTemplates = {
  // Форма создания заявки на платеж
  paymentRequest: {
    steps: [
      {
        id: 'category',
        question: '🏷️ Выберите категорию заявки:',
        options: [
          '💱 Обмен валют',
          '🌍 Международный перевод',
          '💳 Платежная карта',
          '🏦 Банковский перевод',
          '📊 Инвестиции',
          '🔐 Криптовалюта'
        ],
        type: 'choice'
      },
      {
        id: 'amount',
        question: '💰 Укажите сумму:',
        placeholder: 'Например: 1000',
        type: 'number',
        validation: (value) => {
          const num = parseFloat(value);
          return num > 0 ? null : 'Сумма должна быть больше 0';
        }
      },
      {
        id: 'source_currency',
        question: '💱 Выберите исходную валюту:',
        options: ['RUB', 'USD', 'EUR', 'GBP', 'CNY', 'JPY'],
        type: 'choice'
      },
      {
        id: 'target_currency',
        question: '💱 Выберите целевую валюту:',
        options: ['RUB', 'USD', 'EUR', 'GBP', 'CNY', 'JPY'],
        type: 'choice'
      },
      {
        id: 'origin_country',
        question: '🌍 Страна отправителя:',
        placeholder: 'Например: Россия, RU, US, Германия',
        type: 'text',
        validation: (value) => {
          // Умная валидация - принимаем и названия стран, и коды
          const countryMap = {
            'россия': 'RU', 'russia': 'RU', 'ru': 'RU',
            'сша': 'US', 'usa': 'US', 'united states': 'US', 'us': 'US',
            'германия': 'DE', 'germany': 'DE', 'de': 'DE',
            'китай': 'CN', 'china': 'CN', 'cn': 'CN',
            'япония': 'JP', 'japan': 'JP', 'jp': 'JP',
            'великобритания': 'GB', 'britain': 'GB', 'uk': 'GB', 'gb': 'GB',
            'франция': 'FR', 'france': 'FR', 'fr': 'FR',
            'италия': 'IT', 'italy': 'IT', 'it': 'IT',
            'испания': 'ES', 'spain': 'ES', 'es': 'ES',
            'канада': 'CA', 'canada': 'CA', 'ca': 'CA',
            'австралия': 'AU', 'australia': 'AU', 'au': 'AU'
          };
          
          const normalizedValue = value.toLowerCase().trim();
          if (countryMap[normalizedValue]) {
            return null; // Валидация прошла
          }
          
          // Если это код из 2 букв
          if (value.length === 2 && /^[A-Za-z]{2}$/.test(value)) {
            return null;
          }
          
          return 'Укажите страну (например: Россия, RU, США, US) или код страны из 2 букв';
        }
      },
      {
        id: 'destination_country',
        question: '🌍 Страна получателя:',
        placeholder: 'Например: RU, US, DE',
        type: 'text',
        validation: (value) => {
          return value.length === 2 ? null : 'Используйте код страны из 2 букв (RU, US, DE)';
        }
      },
      {
        id: 'sender_name',
        question: '👤 Имя отправителя:',
        placeholder: 'Полное имя',
        type: 'text',
        validation: (value) => {
          return value.length >= 2 ? null : 'Имя должно содержать минимум 2 символа';
        }
      },
      {
        id: 'beneficiary_name',
        question: '👤 Имя получателя:',
        placeholder: 'Полное имя',
        type: 'text',
        validation: (value) => {
          return value.length >= 2 ? null : 'Имя должно содержать минимум 2 символа';
        }
      },
      {
        id: 'purpose',
        question: '📝 Назначение платежа:',
        placeholder: 'Например: Бизнес, Семейные переводы, Обучение',
        type: 'text',
        validation: (value) => {
          return value.length >= 5 ? null : 'Описание должно содержать минимум 5 символов';
        }
      },
      {
        id: 'urgency',
        question: '⏰ Срочность:',
        options: ['🟢 Обычная (1-3 дня)', '🟡 Срочная (до 24 часов)', '🔴 Экстренная (до 2 часов)'],
        type: 'choice'
      },
      {
        id: 'description',
        question: '📋 Дополнительная информация:',
        placeholder: 'Любые детали, которые могут помочь исполнителю',
        type: 'textarea',
        optional: true
      }
    ],

    // Шаблоны для каждого шага
    stepMessages: {
      start: '📝 Создание заявки на международный платеж\n\nДавайте заполним все необходимые поля пошагово.',
      next: '✅ Отлично! Следующий вопрос:',
      back: '⬅️ Вернулись к предыдущему вопросу:',
      validation_error: '❌ Ошибка валидации:',
      summary: '📋 Проверьте введенные данные:',
      confirm: '🤔 Все верно? Отправить заявку?',
      success: '🎉 Заявка успешно создана!',
      cancel: '❌ Создание заявки отменено.'
    }
  },

  // Форма регистрации исполнителя
  executorRegistration: {
    steps: [
      {
        id: 'name',
        question: '👤 Ваше имя:',
        placeholder: 'Как к вам обращаться',
        type: 'text',
        validation: (value) => {
          return value.length >= 2 ? null : 'Имя должно содержать минимум 2 символа';
        }
      },
      {
        id: 'skills',
        question: '🎯 Выберите ваши специализации:',
        options: [
          '💱 Обмен валют',
          '🌍 Международные переводы',
          '💳 Платежные карты',
          '🏦 Банковские операции',
          '📊 Инвестиции',
          '🔐 Криптовалюты',
          '📋 Документооборот',
          '🔒 Compliance'
        ],
        type: 'multiple_choice',
        min_selections: 1
      },
      {
        id: 'experience',
        question: '⏳ Опыт работы:',
        options: [
          '🆕 До 1 года',
          '🟢 1-3 года',
          '🟡 3-5 лет',
          '🔴 5-10 лет',
          '⭐ Более 10 лет'
        ],
        type: 'choice'
      },
      {
        id: 'locations',
        question: '🌍 Рабочие регионы:',
        placeholder: 'Например: RU, EU, US, ASIA',
        type: 'text',
        validation: (value) => {
          const codes = value.split(',').map(c => c.trim().toUpperCase());
          return codes.every(c => c.length === 2) ? null : 'Используйте коды стран из 2 букв через запятую';
        }
      },
      {
        id: 'contact',
        question: '📞 Контакт для связи:',
        placeholder: 'Email или телефон',
        type: 'text',
        validation: (value) => {
          return value.length >= 5 ? null : 'Контакт должен содержать минимум 5 символов';
        }
      },
      {
        id: 'description',
        question: '📝 О себе:',
        placeholder: 'Краткое описание опыта и специализации',
        type: 'textarea',
        optional: true
      }
    ],

    stepMessages: {
      start: '👷 Регистрация исполнителя\n\nРасскажите о себе и своих навыках.',
      next: '✅ Следующий вопрос:',
      back: '⬅️ Предыдущий вопрос:',
      validation_error: '❌ Ошибка:',
      summary: '📋 Проверьте введенные данные:',
      confirm: '🤔 Все верно? Зарегистрироваться?',
      success: '🎉 Регистрация успешна! Теперь вы будете получать заявки.',
      cancel: '❌ Регистрация отменена.'
    }
  },

  // Форма создания предложения
  offerForm: {
    steps: [
      {
        id: 'rate',
        question: '💱 Курс обмена:',
        placeholder: 'Например: 1.05 (1 USD = 1.05 EUR)',
        type: 'number',
        validation: (value) => {
          const num = parseFloat(value);
          return num > 0 ? null : 'Курс должен быть больше 0';
        }
      },
      {
        id: 'fee',
        question: '💸 Комиссия (%):',
        placeholder: 'Например: 2.5',
        type: 'number',
        validation: (value) => {
          const num = parseFloat(value);
          return num >= 0 && num <= 100 ? null : 'Комиссия должна быть от 0 до 100%';
        }
      },
      {
        id: 'settlement_time',
        question: '⏰ Время исполнения:',
        options: [
          '⚡ Мгновенно',
          '🟢 До 1 часа',
          '🟡 До 24 часов',
          '🟠 До 3 дней',
          '🔴 До недели'
        ],
        type: 'choice'
      },
      {
        id: 'notes',
        question: '📝 Дополнительные условия:',
        placeholder: 'Любые важные детали или требования',
        type: 'textarea',
        optional: true
      }
    ],

    stepMessages: {
      start: '💰 Создание предложения\n\nУкажите ваши условия для заявки.',
      next: '✅ Следующий вопрос:',
      validation_error: '❌ Ошибка:',
      summary: '📋 Проверьте предложение:',
      confirm: '🤔 Отправить предложение?',
      success: '✅ Предложение отправлено клиенту!',
      cancel: '❌ Создание предложения отменено.'
    }
  }
};

// Валидаторы для разных типов полей
export const validators = {
  required: (value) => value && value.trim().length > 0 ? null : 'Поле обязательно для заполнения',
  
  email: (value) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(value) ? null : 'Неверный формат email';
  },
  
  phone: (value) => {
    const phoneRegex = /^[\+]?[0-9\s\-\(\)]{10,}$/;
    return phoneRegex.test(value) ? null : 'Неверный формат телефона';
  },
  
  amount: (value) => {
    const num = parseFloat(value);
    return num > 0 ? null : 'Сумма должна быть больше 0';
  },
  
  percentage: (value) => {
    const num = parseFloat(value);
    return num >= 0 && num <= 100 ? null : 'Процент должен быть от 0 до 100';
  },
  
  countryCode: (value) => {
    return value.length === 2 ? null : 'Используйте код страны из 2 букв';
  }
};

// Функции для работы с формами
export const formHelpers = {
  // Получить следующий шаг
  getNextStep: (currentStep, steps) => {
    const currentIndex = steps.findIndex(step => step.id === currentStep);
    return currentIndex < steps.length - 1 ? steps[currentIndex + 1] : null;
  },

  // Получить предыдущий шаг
  getPrevStep: (currentStep, steps) => {
    const currentIndex = steps.findIndex(step => step.id === currentStep);
    return currentIndex > 0 ? steps[currentIndex - 1] : null;
  },

  // Проверить, можно ли перейти к следующему шагу
  canProceed: (currentStep, formData, steps) => {
    const step = steps.find(s => s.id === currentStep);
    if (!step) return false;
    
    if (step.optional) return true;
    
    const value = formData[currentStep];
    if (!value) return false;
    
    if (step.validation) {
      const error = step.validation(value);
      return !error;
    }
    
    return true;
  },

  // Создать сводку по форме
  createSummary: (formData, steps) => {
    const summary = [];
    
    steps.forEach(step => {
      const value = formData[step.id];
      if (value) {
        let displayValue = value;
        
        // Форматируем значения для отображения
        if (step.type === 'multiple_choice' && Array.isArray(value)) {
          displayValue = value.join(', ');
        } else if (step.type === 'choice' && step.options) {
          const option = step.options.find(opt => opt.value === value || opt === value);
          displayValue = option ? option.replace(/^[^\s]*\s/, '') : value;
        }
        
        summary.push(`${step.question}\n${displayValue}`);
      }
    });
    
    return summary.join('\n\n');
  }
};
