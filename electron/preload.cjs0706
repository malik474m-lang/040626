/**
 * TrafficBot Pro v4.0 — Preload Script
 *
 * ✅ Добавлены методы для TopvisorPanel v4.0:
 *    getTopvisorProjects, getTopvisorSummary, getTopvisorHistory,
 *    getTopvisorKeywords, getTopvisorCheckerPrice, topvisorCheckOnDemand
 */
const { contextBridge, ipcRenderer } = require('electron');

const listeners = { log: [], screenshot: [], action: [] };

ipcRenderer.on('automation-log', (_, data) => listeners.log.forEach(cb => cb(data)));
ipcRenderer.on('automation-screenshot', (_, data) => listeners.screenshot.forEach(cb => cb(data)));
ipcRenderer.on('automation-action', (_, data) => listeners.action.forEach(cb => cb(data)));

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,

  // Автоматизация
  startAutomation: (options) => ipcRenderer.invoke('start-automation', options),
  stopAutomation: () => ipcRenderer.invoke('stop-automation'),
  runSearchTask: (params) => ipcRenderer.invoke('run-search-task', params),
  runDirectTask: (params) => ipcRenderer.invoke('run-direct-task', params),
  runReferralTask: (params) => ipcRenderer.invoke('run-referral-task', params),
  warmupProfile: (params) => ipcRenderer.invoke('warmup-profile', params),

  // Прокси
  checkProxy: (proxy) => ipcRenderer.invoke('check-proxy', proxy),
  checkProxiesBatch: (proxies) => ipcRenderer.invoke('check-proxies-batch', proxies),
  checkProxyDetailed: (proxy) => ipcRenderer.invoke('check-proxy-detailed', proxy),

  // RuCaptcha
  getRuCaptchaBalance: (apiKey) => ipcRenderer.invoke('get-rucaptcha-balance', apiKey),

  // ================================================================
  // Topvisor — НОВЫЕ методы для TopvisorPanel v4.0
  // ================================================================

  // Баланс
  getTopvisorBalance: (userId, apiKey) => ipcRenderer.invoke('get-topvisor-balance', userId, apiKey),

  // Проекты (с регионами и searchers)
  getTopvisorProjects: (userId, apiKey) => ipcRenderer.invoke('get-topvisor-projects', userId, apiKey),

  // Сводка позиций (Summary: ТОП-3/10/30, средняя позиция, keywords с positionsData)
  getTopvisorSummary: (userId, apiKey, projectId, date) => ipcRenderer.invoke('get-topvisor-summary', userId, apiKey, projectId, date),

  // История проверок (список дат за последние N дней)
  getTopvisorHistory: (userId, apiKey, projectId, daysBack) => ipcRenderer.invoke('get-topvisor-history', userId, apiKey, projectId, daysBack),

  // Ключевые слова проекта
  getTopvisorKeywords: (userId, apiKey, projectId) => ipcRenderer.invoke('get-topvisor-keywords', userId, apiKey, projectId),

  // Стоимость проверки позиций
  getTopvisorCheckerPrice: (userId, apiKey, projectId, regionsIndexes) => ipcRenderer.invoke('get-topvisor-checker-price', userId, apiKey, projectId, regionsIndexes),

  // Запуск проверки позиций on-demand
  topvisorCheckOnDemand: (userId, apiKey, projectId, keywordIds, regionsIndexes) => ipcRenderer.invoke('topvisor-check-on-demand', userId, apiKey, projectId, keywordIds, regionsIndexes),

  // ================================================================
  // Topvisor — старые методы (обратная совместимость)
  // ================================================================
  topvisorGetProjects: (userId, apiKey) => ipcRenderer.invoke('topvisor-get-projects', userId, apiKey),
  topvisorGetPositions: (params) => ipcRenderer.invoke('topvisor-get-positions', params),
  topvisorCheckPositions: (params) => ipcRenderer.invoke('topvisor-check-positions', params),
  topvisorGetKeywords: (params) => ipcRenderer.invoke('topvisor-get-keywords', params),

  // WhatIsMyBrowser
  validateUserAgent: (apiKey, userAgent) => ipcRenderer.invoke('validate-user-agent', apiKey, userAgent),

  // Антидетект проверка
  checkAntidetect: (params) => ipcRenderer.invoke('check-antidetect', params),

  // Cookies
  getProfileCookiesInfo: (profileId) => ipcRenderer.invoke('get-profile-cookies-info', profileId),
  clearProfileCookies: (profileId) => ipcRenderer.invoke('clear-profile-cookies', profileId),

  // Системные
  getAppPath: () => ipcRenderer.invoke('get-app-path'),

  // Файлы
  openFileDialog: (options) => ipcRenderer.invoke('openFileDialog', options),
  saveFileDialog: (content, name) => ipcRenderer.invoke('saveFileDialog', content, name),

  // События
  onAutomationLog: (cb) => listeners.log.push(cb),
  onAutomationScreenshot: (cb) => listeners.screenshot.push(cb),
  onAutomationAction: (cb) => listeners.action.push(cb),
  removeAutomationListeners: () => { listeners.log = []; listeners.screenshot = []; listeners.action = []; },
});

console.log('TrafficBot Pro v4.0 — Preload loaded');
