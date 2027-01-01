# Coaching AI Voice

Голосовой AI-тренер английского языка. Проект развивается как самостоятельная voice-first версия исходного [Coaching-ai](https://github.com/nobigllebowski/Coaching-ai).

## Принцип продукта

- **Обучение проходит голосом:** разговор, аудирование, произношение, устные упражнения и ролевые сценарии.
- Текст не является запасным способом прохождения урока. Субтитры и расшифровки могут использоваться как вспомогательная функция, если пользователь её включил.
- Настройки, статистика, история занятий и послесессионный разбор могут отображаться текстом.
- Уровни обучения: A0–C2. Тренер должен адаптировать сложность речи, темп, исправления и повторение материала к уровню ученика.
- Основной сценарий — английский (en-US). Существующие языковые профили исходного приложения сохраняются на этапе миграции, но дальнейшая учебная методика ориентируется на английский.

## Технологии

- React, TypeScript, Vite и PWA.
- Node.js / Express backend.
- Gemini Live API для двустороннего аудиопотока.
- Firebase Authentication и Cloud Firestore.
- WebSocket endpoint: `/api/live-voice`.
- Входящий PCM: 16 kHz; исходящий PCM: 24 kHz.

## Переменные окружения

См. `.env.example`.

- `GEMINI_API_KEY` — серверный ключ Gemini API. Не помещайте его в клиентский код и не коммитьте реальные секреты.
- `FIREBASE_PROJECT_ID` — Firebase project ID для проверки токенов.
- `APP_URL` — публичный URL приложения, используемый при проверке WebSocket Origin.
- Firebase client configuration — параметры публичного клиентского Firebase-приложения; правила Firestore должны быть опубликованы отдельно в Firebase Console.

## Локальный запуск

```bash
npm install
npm run dev
```

Проверка типов и production-сборка:

```bash
npm run typecheck
npm run build
npm start
```

Production build теперь сначала запускает TypeScript-проверку. Сервер запускается через `tsx`, чтобы не зависеть от экспериментальной поддержки TypeScript в конкретной версии Node.js.

**Важно о Firebase:** `firebase-applet-config.json` перенесён из исходного приложения и пока указывает на тот же Firebase project. Поэтому две версии приложения могут использовать одну и ту же Firebase Authentication и Firestore базу. Если нужна полностью независимая копия, сначала создай отдельный Firebase project, замени клиентскую конфигурацию, настрой Authentication, опубликуй Firestore Rules и укажи новый `FIREBASE_PROJECT_ID` в секретах хостинга.

## Развёртывание в Google AI Studio

Подробная инструкция: [docs/AI_STUDIO_DEPLOYMENT.md](docs/AI_STUDIO_DEPLOYMENT.md).

## Перед публикацией

1. Настроить Gemini API key и Firebase secrets в окружении хостинга.
2. Проверить Firebase Authentication providers и разрешённые домены.
3. Опубликовать и проверить Firestore Security Rules.
4. Проверить голосовую сессию на iPhone Safari и desktop Chrome: разрешение микрофона, запуск аудиоконтекстов, прерывание речи, reconnect и завершение сессии.
5. Запустить `npm run typecheck` и `npm run build`.
6. Проверить, что в Git нет реальных ключей, service-account JSON и пользовательских данных.

## Текущее состояние

Репозиторий содержит исходную копию приложения и первые исправления качества данных CEFR и production-проверки типов. Это ещё не подтверждение полного QA: голосовой поток, Firebase и Cloud Run должны быть проверены в реальном окружении до публичного релиза.
