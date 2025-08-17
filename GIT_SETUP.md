# 🚀 Настройка Git репозитория FBR

## ✅ Что уже сделано

- ✅ Git репозиторий инициализирован
- ✅ Все файлы добавлены в индекс
- ✅ Первый коммит создан
- ✅ README.md обновлен

## 🔗 Подключение к удаленному репозиторию

### 1. Создайте репозиторий на GitHub/GitLab

1. Перейдите на [GitHub](https://github.com) или [GitLab](https://gitlab.com)
2. Создайте новый репозиторий с именем `FBR` или `fbr-bot`
3. **НЕ** инициализируйте с README, .gitignore или лицензией

### 2. Подключите локальный репозиторий

```bash
# Добавьте удаленный репозиторий
git remote add origin https://github.com/YOUR_USERNAME/FBR.git

# Или для GitLab
git remote add origin https://gitlab.com/YOUR_USERNAME/FBR.git
```

### 3. Отправьте код на сервер

```bash
# Отправьте все ветки
git push -u origin master

# Для основной ветки (если используете main)
git branch -M main
git push -u origin main
```

## 📋 Основные Git команды для проекта

### Ежедневная работа
```bash
# Проверить статус
git status

# Посмотреть изменения
git diff

# Добавить изменения
git add .

# Создать коммит
git commit -m "Описание изменений"

# Отправить изменения
git push
```

### Работа с ветками
```bash
# Создать новую ветку
git checkout -b feature/new-feature

# Переключиться на ветку
git checkout branch-name

# Слить ветку в master
git checkout master
git merge feature/new-feature
```

### Обновление с сервера
```bash
# Получить изменения
git pull origin master

# Или пошагово
git fetch origin
git merge origin/master
```

## 🔧 Настройка Git

### Настройка пользователя
```bash
git config --global user.name "Ваше Имя"
git config --global user.email "your.email@example.com"
```

### Настройка редактора
```bash
# Для VS Code
git config --global core.editor "code --wait"

# Для Notepad++
git config --global core.editor "notepad++"
```

## 📝 Правила коммитов

### Формат сообщений
```
тип(область): краткое описание

Примеры:
feat(bot): добавить команду /admin
fix(api): исправить ошибку в /health endpoint
docs(readme): обновить инструкции по установке
refactor(core): упростить логику SimpleLLM
```

### Типы коммитов
- `feat` - новая функциональность
- `fix` - исправление ошибок
- `docs` - документация
- `style` - форматирование кода
- `refactor` - рефакторинг
- `test` - тесты
- `chore` - технические задачи

## 🚨 Важные моменты

1. **Никогда не коммитьте** файл `.env` с реальными токенами
2. **Всегда делайте** `git pull` перед началом работы
3. **Создавайте ветки** для новых функций
4. **Пишите понятные** сообщения коммитов
5. **Регулярно отправляйте** изменения на сервер

## 🔍 Полезные команды

```bash
# История коммитов
git log --oneline --graph

# Статистика изменений
git log --stat

# Поиск по коммитам
git log --grep="ключевое слово"

# Отмена последнего коммита
git reset --soft HEAD~1
```

## 📚 Дополнительные ресурсы

- [Git Documentation](https://git-scm.com/doc)
- [GitHub Guides](https://guides.github.com/)
- [Git Cheat Sheet](https://education.github.com/git-cheat-sheet-education.pdf)
