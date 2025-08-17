// Парсер свободных заявок для FBR
import { formTemplates, validators } from '../templates/forms.js';

export class RequestParser {
  constructor() {
    this.categories = {
      'обмен': '💱 Обмен валют',
      'валют': '💱 Обмен валют',
      'курс': '💱 Обмен валют',
      'перевод': '🌍 Международный перевод',
      'перевести': '🌍 Международный перевод',
      'платеж': '🌍 Международный перевод',
      'карта': '💳 Платежная карта',
      'банк': '🏦 Банковский перевод',
      'банковск': '🏦 Банковский перевод',
      'инвестиц': '📊 Инвестиции',
      'крипто': '🔐 Криптовалюта',
      'биткоин': '🔐 Криптовалюта',
      'usdt': '🔐 Криптовалюта'
    };

    this.currencies = {
      'рубль': 'RUB',
      'рубл': 'RUB',
      'rur': 'RUB',
      'rub': 'RUB',
      'доллар': 'USD',
      'долла': 'USD',
      'usd': 'USD',
      'евро': 'EUR',
      'eur': 'EUR',
      'фунт': 'GBP',
      'gbp': 'GBP',
      'юань': 'CNY',
      'cny': 'CNY',
      'йена': 'JPY',
      'jpy': 'JPY'
    };

    this.countries = {
      'россия': 'RU',
      'рф': 'RU',
      'ru': 'RU',
      'америка': 'US',
      'usa': 'US',
      'us': 'US',
      'германия': 'DE',
      'de': 'DE',
      'китай': 'CN',
      'cn': 'CN',
      'япония': 'JP',
      'jp': 'JP',
      'великобритания': 'GB',
      'gb': 'GB',
      'франция': 'FR',
      'fr': 'FR'
    };
  }

  // Основной метод парсинга
  parseRequest(text) {
    const normalizedText = text.toLowerCase().replace(/[^\w\s]/g, ' ');
    const words = normalizedText.split(/\s+/);
    
    const result = {
      category: this.extractCategory(normalizedText),
      amount: this.extractAmount(normalizedText),
      source_currency: this.extractSourceCurrency(normalizedText),
      target_currency: this.extractTargetCurrency(normalizedText),
      origin_country: this.extractOriginCountry(normalizedText),
      destination_country: this.extractDestinationCountry(normalizedText),
      sender_name: this.extractSenderName(normalizedText),
      beneficiary_name: this.extractBeneficiaryName(normalizedText),
      purpose: this.extractPurpose(normalizedText),
      urgency: this.extractUrgency(normalizedText),
      description: text.trim(),
      confidence: 0,
      missing_fields: [],
      suggestions: []
    };

    // Вычисляем уверенность в парсинге
    result.confidence = this.calculateConfidence(result);
    
    // Определяем недостающие поля
    result.missing_fields = this.getMissingFields(result);
    
    // Генерируем предложения по улучшению
    result.suggestions = this.generateSuggestions(result);
    
    return result;
  }

  // Извлечение категории
  extractCategory(text) {
    for (const [keyword, category] of Object.entries(this.categories)) {
      if (text.includes(keyword)) {
        return category;
      }
    }
    return null;
  }

  // Извлечение суммы
  extractAmount(text) {
    const amountPatterns = [
      /(\d+)\s*(?:тысяч|тыс|k|к)/i,
      /(\d+)\s*(?:миллион|млн|m)/i,
      /(\d+)\s*(?:рубл|доллар|евро|usd|eur|rub)/i,
      /сумма[:\s]*(\d+)/i,
      /(\d+)\s*(?:руб|дол|евр)/i
    ];

    for (const pattern of amountPatterns) {
      const match = text.match(pattern);
      if (match) {
        let amount = parseInt(match[1]);
        
        // Обработка тысяч и миллионов
        if (text.includes('тысяч') || text.includes('тыс') || text.includes('k') || text.includes('к')) {
          amount *= 1000;
        }
        if (text.includes('миллион') || text.includes('млн') || text.includes('m')) {
          amount *= 1000000;
        }
        
        return amount;
      }
    }
    return null;
  }

  // Извлечение исходной валюты
  extractSourceCurrency(text) {
    const fromPatterns = [
      /из\s+(\w+)/i,
      /отправляю\s+(\w+)/i,
      /меняю\s+(\w+)/i,
      /у\s+меня\s+(\w+)/i
    ];

    for (const pattern of fromPatterns) {
      const match = text.match(pattern);
      if (match) {
        const currency = this.normalizeCurrency(match[1]);
        if (currency) return currency;
      }
    }

    // Поиск по ключевым словам
    for (const [keyword, currency] of Object.entries(this.currencies)) {
      if (text.includes(keyword)) {
        return currency;
      }
    }

    return null;
  }

  // Извлечение целевой валюты
  extractTargetCurrency(text) {
    const toPatterns = [
      /в\s+(\w+)/i,
      /на\s+(\w+)/i,
      /получить\s+(\w+)/i,
      /нужны\s+(\w+)/i
    ];

    for (const pattern of toPatterns) {
      const match = text.match(pattern);
      if (match) {
        const currency = this.normalizeCurrency(match[1]);
        if (currency) return currency;
      }
    }

    return null;
  }

  // Извлечение страны отправителя
  extractOriginCountry(text) {
    const fromPatterns = [
      /из\s+(\w+)/i,
      /отправляю\s+из\s+(\w+)/i,
      /находясь\s+в\s+(\w+)/i
    ];

    for (const pattern of fromPatterns) {
      const match = text.match(pattern);
      if (match) {
        const country = this.normalizeCountry(match[1]);
        if (country) return country;
      }
    }

    return null;
  }

  // Извлечение страны получателя
  extractDestinationCountry(text) {
    const toPatterns = [
      /в\s+(\w+)/i,
      /отправить\s+в\s+(\w+)/i,
      /получатель\s+в\s+(\w+)/i
    ];

    for (const pattern of toPatterns) {
      const match = text.match(pattern);
      if (match) {
        const country = this.normalizeCountry(match[1]);
        if (country) return country;
      }
    }

    return null;
  }

  // Извлечение имени отправителя
  extractSenderName(text) {
    const patterns = [
      /я\s+(\w+\s+\w+)/i,
      /меня\s+зовут\s+(\w+\s+\w+)/i,
      /отправитель\s+(\w+\s+\w+)/i
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        return match[1].trim();
      }
    }

    return null;
  }

  // Извлечение имени получателя
  extractBeneficiaryName(text) {
    const patterns = [
      /получатель\s+(\w+\s+\w+)/i,
      /для\s+(\w+\s+\w+)/i,
      /перевести\s+(\w+\s+\w+)/i
    ];

    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        return match[1].trim();
      }
    }

    return null;
  }

  // Извлечение назначения
  extractPurpose(text) {
    const purposeKeywords = ['бизнес', 'семья', 'обучение', 'лечение', 'покупка', 'инвестиции'];
    
    for (const keyword of purposeKeywords) {
      if (text.includes(keyword)) {
        return keyword;
      }
    }

    return null;
  }

  // Извлечение срочности
  extractUrgency(text) {
    if (text.includes('срочно') || text.includes('быстро') || text.includes('немедленно')) {
      return '🟡 Срочная (до 24 часов)';
    }
    if (text.includes('очень срочно') || text.includes('экстренно') || text.includes('критично')) {
      return '🔴 Экстренная (до 2 часов)';
    }
    
    return '🟢 Обычная (1-3 дня)';
  }

  // Нормализация валюты
  normalizeCurrency(text) {
    const normalized = text.toLowerCase().trim();
    return this.currencies[normalized] || null;
  }

  // Нормализация страны
  normalizeCountry(text) {
    const normalized = text.toLowerCase().trim();
    return this.countries[normalized] || null;
  }

  // Вычисление уверенности в парсинге
  calculateConfidence(result) {
    let score = 0;
    const totalFields = 11;
    
    if (result.category) score++;
    if (result.amount) score++;
    if (result.source_currency) score++;
    if (result.target_currency) score++;
    if (result.origin_country) score++;
    if (result.destination_country) score++;
    if (result.sender_name) score++;
    if (result.beneficiary_name) score++;
    if (result.purpose) score++;
    if (result.urgency) score++;
    if (result.description) score++;
    
    return Math.round((score / totalFields) * 100);
  }

  // Получение недостающих полей
  getMissingFields(result) {
    const requiredFields = [
      { key: 'category', name: 'Категория заявки' },
      { key: 'amount', name: 'Сумма' },
      { key: 'source_currency', name: 'Исходная валюта' },
      { key: 'target_currency', name: 'Целевая валюта' },
      { key: 'origin_country', name: 'Страна отправителя' },
      { key: 'destination_country', name: 'Страна получателя' },
      { key: 'sender_name', name: 'Имя отправителя' },
      { key: 'beneficiary_name', name: 'Имя получателя' },
      { key: 'purpose', name: 'Назначение платежа' }
    ];

    return requiredFields
      .filter(field => !result[field.key])
      .map(field => field.name);
  }

  // Генерация предложений по улучшению
  generateSuggestions(result) {
    const suggestions = [];
    
    if (!result.category) {
      suggestions.push('Укажите категорию заявки (обмен валют, перевод, карта и т.д.)');
    }
    
    if (!result.amount) {
      suggestions.push('Укажите сумму платежа');
    }
    
    if (!result.source_currency) {
      suggestions.push('Укажите валюту, которую отправляете');
    }
    
    if (!result.target_currency) {
      suggestions.push('Укажите валюту, которую хотите получить');
    }
    
    if (!result.origin_country) {
      suggestions.push('Укажите страну отправителя (например: RU, US, DE)');
    }
    
    if (!result.destination_country) {
      suggestions.push('Укажите страну получателя (например: RU, US, DE)');
    }
    
    if (!result.sender_name) {
      suggestions.push('Укажите имя отправителя');
    }
    
    if (!result.beneficiary_name) {
      suggestions.push('Укажите имя получателя');
    }
    
    if (!result.purpose) {
      suggestions.push('Укажите назначение платежа (бизнес, семья, обучение)');
    }
    
    return suggestions;
  }

  // Создание структурированной заявки
  createStructuredRequest(parsedData) {
    return {
      title: this.generateTitle(parsedData),
      category: parsedData.category || 'Неопределено',
      description: parsedData.description,
      budget: parsedData.amount,
      currency: parsedData.source_currency || 'RUB',
      // Дополнительные поля для платежа
      amount: parsedData.amount,
      source_currency: parsedData.source_currency,
      target_currency: parsedData.target_currency,
      origin_country: parsedData.origin_country,
      destination_country: parsedData.destination_country,
      sender_name: parsedData.sender_name,
      beneficiary_name: parsedData.beneficiary_name,
      purpose: parsedData.purpose,
      urgency: parsedData.urgency
    };
  }

  // Генерация заголовка заявки
  generateTitle(parsedData) {
    if (parsedData.category) {
      return `${parsedData.category} - ${parsedData.amount || 'сумма не указана'} ${parsedData.source_currency || ''}`;
    }
    return 'Заявка на платеж';
  }

  // Форматирование результата для отображения
  formatParsedResult(parsedData) {
    let result = `📋 Результат анализа заявки\n\n`;
    result += `🎯 Уверенность: ${parsedData.confidence}%\n\n`;
    
    if (parsedData.category) {
      result += `🏷️ Категория: ${parsedData.category}\n`;
    }
    
    if (parsedData.amount) {
      result += `💰 Сумма: ${parsedData.amount}\n`;
    }
    
    if (parsedData.source_currency) {
      result += `💱 Отправляю: ${parsedData.source_currency}\n`;
    }
    
    if (parsedData.target_currency) {
      result += `💱 Получаю: ${parsedData.target_currency}\n`;
    }
    
    if (parsedData.origin_country) {
      result += `🌍 Откуда: ${parsedData.origin_country}\n`;
    }
    
    if (parsedData.destination_country) {
      result += `🌍 Куда: ${parsedData.destination_country}\n`;
    }
    
    if (parsedData.sender_name) {
      result += `👤 Отправитель: ${parsedData.sender_name}\n`;
    }
    
    if (parsedData.beneficiary_name) {
      result += `👤 Получатель: ${parsedData.beneficiary_name}\n`;
    }
    
    if (parsedData.purpose) {
      result += `📝 Назначение: ${parsedData.purpose}\n`;
    }
    
    if (parsedData.urgency) {
      result += `⏰ Срочность: ${parsedData.urgency}\n`;
    }
    
    if (parsedData.missing_fields.length > 0) {
      result += `\n❌ Недостающие поля:\n`;
      parsedData.missing_fields.forEach(field => {
        result += `• ${field}\n`;
      });
    }
    
    if (parsedData.suggestions.length > 0) {
      result += `\n💡 Рекомендации:\n`;
      parsedData.suggestions.forEach(suggestion => {
        result += `• ${suggestion}\n`;
      });
    }
    
    return result;
  }
}
