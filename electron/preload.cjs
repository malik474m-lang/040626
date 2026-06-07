/**
 * TrafficBot Pro v4.2 — Preload Script
 *
 * ✅ ИСПРАВЛЕНО v4.2:
 *   - ВСЕ IPC каналы точно совпадают с main.cjs v4.0
 *   - Topvisor: ПОЗИЦИОННЫЕ аргументы (не объект) — как в main.cjs
 *   - RuCaptcha: канал get-rucaptcha-balance (как в main.cjs)
 *   - Антидетект: канал check-antidetect (как в main.cjs)
 *   - Файлы: openFileDialog, saveFileDialog (как в main.cjs)
 */
const { contextBridge, ipcRenderer } = require('electron');

const listeners = { log: [], screenshot: [], action: [] };

ipcRenderer.on('automation-log', (_, data) => listeners.log.forEach(cb => cb(data)));
ipcRenderer.on('automation-screenshot', (_, data) => listeners.screenshot.forEach(cb => cb(data)));
ipcRenderer.on('automation-action', (_, data) => listeners.action.forEach(cb => cb(data)));

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,

  // ================================================================
  // Автоматизация — совпадает с main.cjs
  // ================================================================
  startAutomation: (options) => ipcRenderer.invoke('start-automation', options),
  stopAutomation: () => ipcRenderer.invoke('stop-automation'),

  // Задачи — аргументы как объект (main.cjs деструктурирует)
  runSearchTask: (params) => ipcRenderer.invoke('run-search-task', params),
  warmupProfile: (params) => ipcRenderer.invoke('warmup-profile', params),

  // Прямой визит — main.cjs ожидает { profile, targetUrl, minTimeOnSite, ... }
  runDirectTask: (params) => ipcRenderer.invoke('run-direct-task', params),
  runDirectVisit: (params) => ipcRenderer.invoke('run-direct-task', params), // алиас для appStore

  // Реферальный визит
  runReferralTask: (params) => ipcRenderer.invoke('run-referral-task', params),

  // ================================================================
  // Прокси — совпадает с main.cjs
  // ================================================================
  checkProxy: (proxy) => ipcRenderer.invoke('check-proxy', proxy),
  checkProxiesBatch: (proxies) => ipcRenderer.invoke('check-proxies-batch', proxies),
  checkProxyDetailed: (proxy) => ipcRenderer.invoke('check-proxy-detailed', proxy),

  // ================================================================
  // RuCaptcha — канал get-rucaptcha-balance (как в main.cjs)
  // ================================================================
  getRuCaptchaBalance: (apiKey) => ipcRenderer.invoke('get-rucaptcha-balance', apiKey),

  // ================================================================
  // Topvisor — ПОЗИЦИОННЫЕ аргументы (как принимает main.cjs v4.0)
  //
  // main.cjs:  ipcMain.handle('get-topvisor-balance', async (_, userId, apiKey) => ...)
  // preload:   ipcRenderer.invoke('get-topvisor-balance', userId, apiKey)
  // ================================================================

  // Баланс
  getTopvisorBalance: (userId, apiKey) =>
    ipcRenderer.invoke('get-topvisor-balance', userId, apiKey),

  // Проекты (с регионами и searchers)
  getTopvisorProjects: (userId, apiKey) =>
    ipcRenderer.invoke('get-topvisor-projects', userId, apiKey),

  // Сводка позиций (Summary: ТОП-3/10/30, средняя позиция, keywords с positionsData)
  getTopvisorSummary: (userId, apiKey, projectId, date) =>
    ipcRenderer.invoke('get-topvisor-summary', userId, apiKey, projectId, date),

  // История проверок (список дат за последние N дней)
  getTopvisorHistory: (userId, apiKey, projectId, daysBack) =>
    ipcRenderer.invoke('get-topvisor-history', userId, apiKey, projectId, daysBack),

  // Ключевые слова проекта
  getTopvisorKeywords: (userId, apiKey, projectId) =>
    ipcRenderer.invoke('get-topvisor-keywords', userId, apiKey, projectId),

  // Стоимость проверки позиций
  getTopvisorCheckerPrice: (userId, apiKey, projectId, regionsIndexes) =>
    ipcRenderer.invoke('get-topvisor-checker-price', userId, apiKey, projectId, regionsIndexes),

  // Запуск проверки позиций on-demand
  topvisorCheckOnDemand: (userId, apiKey, projectId, keywordIds, regionsIndexes) =>
    ipcRenderer.invoke('topvisor-check-on-demand', userId, apiKey, projectId, keywordIds, regionsIndexes),

  // Обратная совместимость (старые методы из main.cjs)
  topvisorGetProjects: (userId, apiKey) =>
    ipcRenderer.invoke('topvisor-get-projects', userId, apiKey),
  topvisorGetPositions: (params) =>
    ipcRenderer.invoke('topvisor-get-positions', params),
  topvisorCheckPositions: (params) =>
    ipcRenderer.invoke('topvisor-check-positions', params),
  topvisorGetKeywords: (params) =>
    ipcRenderer.invoke('topvisor-get-keywords', params),

  // ================================================================
  // WhatIsMyBrowser — канал validate-user-agent (как в main.cjs)
  // ================================================================
  validateUserAgent: (apiKey, userAgent) =>
    ipcRenderer.invoke('validate-user-agent', apiKey, userAgent),

  // ================================================================
  // Антидетект — канал check-antidetect (как в main.cjs)
  // ================================================================
  checkAntidetect: (params) => ipcRenderer.invoke('check-antidetect', params),

  // ================================================================
  // Cookies — каналы совпадают с main.cjs
  // ================================================================
  getProfileCookiesInfo: (profileId) => ipcRenderer.invoke('get-profile-cookies-info', profileId),
  clearProfileCookies: (profileId) => ipcRenderer.invoke('clear-profile-cookies', profileId),

  // ================================================================
  // Системные — совпадает с main.cjs
  // ================================================================
  getAppPath: () => ipcRenderer.invoke('get-app-path'),

  // ================================================================
  // Файлы — каналы openFileDialog, saveFileDialog (как в main.cjs)
  // ================================================================
  openFileDialog: (options) => ipcRenderer.invoke('openFileDialog', options),
  saveFileDialog: (content, name) => ipcRenderer.invoke('saveFileDialog', content, name),

  // ================================================================
  // События (подписка на IPC из main process)
  // ================================================================
  onAutomationLog: (cb) => { listeners.log.push(cb); },
  onAutomationScreenshot: (cb) => { listeners.screenshot.push(cb); },
  onAutomationAction: (cb) => { listeners.action.push(cb); },
  removeAutomationListeners: () => {
    listeners.log = [];
    listeners.screenshot = [];
    listeners.action = [];
  },
});

console.log('TrafficBot Pro v4.2 — Preload loaded');
