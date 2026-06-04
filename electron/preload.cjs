/**
 * TrafficBot Pro v3.0 — Preload Script
 * ЗАМЕНИТЬ: electron/preload.cjs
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

  // Topvisor
  getTopvisorBalance: (userId, apiKey) => ipcRenderer.invoke('get-topvisor-balance', userId, apiKey),
  topvisorGetProjects: (userId, apiKey) => ipcRenderer.invoke('topvisor-get-projects', userId, apiKey),
  topvisorGetPositions: (params) => ipcRenderer.invoke('topvisor-get-positions', params),
  topvisorCheckPositions: (params) => ipcRenderer.invoke('topvisor-check-positions', params),
  topvisorGetKeywords: (params) => ipcRenderer.invoke('topvisor-get-keywords', params),

  // WhatIsMyBrowser
  validateUserAgent: (apiKey, userAgent) => ipcRenderer.invoke('validate-user-agent', apiKey, userAgent),
  validateUserAgentsBatch: (apiKey, userAgents) => ipcRenderer.invoke('validate-user-agents-batch', apiKey, userAgents),

  // WhatIsMyBrowser — индивидуальная валидация UA профиля
  validateUserAgentDetailed: (apiKey, userAgent, thresholds) =>
    ipcRenderer.invoke('whatismybrowser-validate-ua', { apiKey, userAgent, thresholds }),

  // WhatIsMyBrowser — информация об аккаунте/баланс запросов
  getWhatIsMyBrowserAccount: (apiKey) =>
    ipcRenderer.invoke('whatismybrowser-account', apiKey),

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

console.log('TrafficBot Pro v3.0 — Preload loaded');
