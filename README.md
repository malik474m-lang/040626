# TrafficBot Pro v4.0 — Исправления v1

## 🔧 Что исправлено

### 1. Прокси не работали — IPC каналы рассинхронизированы
- `preload.cjs` вызывал `check-proxy`, а `main.cjs` слушал другие каналы
- Добавлены все недостающие IPC хендлеры в `main.cjs`

### 2. Метрика не видела визиты
- Усилена отправка pageview через `ym()` API с принудительным referer
- Добавлено ожидание инициализации счётчиков
- Гарантированная отправка hit даже если естественный referrer пуст

### 3. Пустой экран BehaviorVisualizer
- Подключены IPC events `automation-screenshot` и `automation-action` к UI
- Добавлена трансляция действий из `browser-automation.cjs` в renderer

### 4. Topvisor — рассинхронизация IPC каналов
- `preload.cjs` вызывал `get-topvisor-balance`, а `main.cjs` слушал `topvisor-balance`
- Синхронизированы ВСЕ имена каналов

## 📁 Какие файлы заменить

```
v1/electron/main.cjs           → electron/main.cjs        (ЗАМЕНИТЬ)
v1/electron/preload.cjs        → electron/preload.cjs     (ЗАМЕНИТЬ)
v1/electron/browser-automation.cjs → electron/browser-automation.cjs (ЗАМЕНИТЬ)
v1/src/components/BehaviorVisualizer.tsx → src/components/BehaviorVisualizer.tsx (ЗАМЕНИТЬ)
v1/src/store/appStore.ts       → src/store/appStore.ts    (ЗАМЕНИТЬ)
```

## 🚀 После замены

```bash
npm install
npm run build
START-ELECTRON.bat
```
