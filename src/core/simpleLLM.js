// Простой ЛЛМ модуль для FBR (без внешних API)

export class SimpleLLM {
  constructor() {
    this.patterns = {
      // Понимание категорий
      categories: {
        'обмен': '💱 Обмен валют',
        'валют': '💱 Обмен валют',
        'доллар': '💱 Обмен валют',
        'евро': '💱 Обмен валют',
        'рубль': '💱 Обмен валют',
        'перевод': '🌍 Международный перевод',
        'международный': '🌍 Международный перевод',
        'карта': '💳 Платежная карта',
        'платеж': '💳 Платежная карта',
        'банк': '🏦 Банковский перевод',
        'банковский': '🏦 Банковский перевод',
        'инвестиции': '📊 Инвестиции',
        'инвестировать': '📊 Инвестиции',
        'крипта': '🔐 Криптовалюта',
        'биткоин': '🔐 Криптовалюта',
        'эфир': '🔐 Криптовалюта'
      },
      
      // Понимание валют
      currencies: {
        'рубль': 'RUB', 'рубли': 'RUB', 'руб': 'RUB', 'ruble': 'RUB',
        'доллар': 'USD', 'доллары': 'USD', 'долларов': 'USD', 'usd': 'USD', 'dollar': 'USD',
        'евро': 'EUR', 'euro': 'EUR', 'eur': 'EUR',
        'фунт': 'GBP', 'фунты': 'GBP', 'gbp': 'GBP', 'pound': 'GBP',
        'юань': 'CNY', 'yuan': 'CNY', 'cny': 'CNY',
        'иена': 'JPY', 'yen': 'JPY', 'jpy': 'JPY'
      },
      
      // Понимание стран
      countries: {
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
      }
    };
  }

  // Анализ сообщения и понимание намерений
  analyzeMessage(message, context = {}) {
    const text = message.toLowerCase().trim();
    const result = {
      understood: false,
      suggestions: [],
      confidence: 0,
      original: message
    };

    // Анализируем контекст
    if (context.currentStep === 'category') {
      const category = this.understandCategory(text);
      if (category) {
        result.understood = true;
        result.suggestions = [category];
        result.confidence = 0.9;
      }
    }

    if (context.currentStep === 'source_currency' || context.currentStep === 'target_currency') {
      const currency = this.understandCurrency(text);
      if (currency) {
        result.understood = true;
        result.suggestions = [currency];
        result.confidence = 0.9;
      }
    }

    if (context.currentStep === 'origin_country' || context.currentStep === 'destination_country') {
      const country = this.understandCountry(text);
      if (country) {
        result.understood = true;
        result.suggestions = [country];
        result.confidence = 0.9;
      }
    }

    // Если ничего не поняли, даем подсказки
    if (!result.understood) {
      result.suggestions = this.getSuggestions(context.currentStep);
      result.confidence = 0.3;
    }

    return result;
  }

  // Понимание категории
  understandCategory(text) {
    for (const [pattern, category] of Object.entries(this.patterns.categories)) {
      if (text.includes(pattern)) {
        return category;
      }
    }
    return null;
  }

  // Понимание валюты
  understandCurrency(text) {
    for (const [pattern, currency] of Object.entries(this.patterns.currencies)) {
      if (text.includes(pattern)) {
        return currency;
      }
    }
    return null;
  }

  // Понимание страны
  understandCountry(text) {
    for (const [pattern, country] of Object.entries(this.patterns.countries)) {
      if (text.includes(pattern)) {
        return country;
      }
    }
    return null;
  }

  // Получение подсказок для текущего шага
  getSuggestions(step) {
    switch (step) {
      case 'category':
        return [
          '💱 Обмен валют',
          '🌍 Международный перевод',
          '💳 Платежная карта',
          '🏦 Банковский перевод',
          '📊 Инвестиции',
          '🔐 Криптовалюта'
        ];
      case 'source_currency':
      case 'target_currency':
        return ['RUB', 'USD', 'EUR', 'GBP', 'CNY', 'JPY'];
      case 'origin_country':
      case 'destination_country':
        return ['Россия', 'RU', 'США', 'US', 'Германия', 'DE'];
      default:
        return [];
    }
  }

  // Генерация умного ответа
  generateResponse(message, context) {
    const analysis = this.analyzeMessage(message, context);
    
    if (analysis.understood) {
      return {
        text: `🤖 Понял! Вы выбрали: ${analysis.suggestions[0]}`,
        confidence: analysis.confidence,
        suggestion: analysis.suggestions[0]
      };
    } else {
      return {
        text: `🤖 Не совсем понял. Попробуйте выбрать из списка или опишите подробнее.`,
        confidence: analysis.confidence,
        suggestions: analysis.suggestions
      };
    }
  }
}
