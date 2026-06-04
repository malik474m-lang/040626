/**
 * main.cjs v3.1 — Electron Main Process
 *
 * ИСПРАВЛЕНО v3.1:
 * - Topvisor API: правильные endpoints (edit/positions_2/checker/go вместо get/.../start)
 * - Все Topvisor методы проверены по документации https://topvisor.com/api/v2-services/
 */
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { BrowserAutomation } = require('./browser-automation.cjs');

let mainWindow = null;
let automation = null;
const isDev = process.argv.includes('--dev');

let _fetch = null;
async function gf() {
  if (_fetch) return _fetch;
  if (typeof globalThis.fetch === 'function') { _fetch = globalThis.fetch; return _fetch; }
  try { const m = await import('node-fetch'); _fetch = m.default || m; } catch { _fetch = require('node-fetch'); }
  return _fetch;
}

// ================================================================
//  Topvisor API helper
//  Документация: https://topvisor.com/api/v2-services/
// ================================================================
// v3.7: Topvisor API helper — trailing slash обязателен!
async function topvisorRequest(userId, apiKey, method, params = {}) {
  const f = await gf();
  // SDK Topvisor использует trailing slash: /get/projects_2/projects/
  const path = method.endsWith('/') ? method : method + '/';
  const url = `https://api.topvisor.com/v2/json/${path}`;
  const body = { ...params };

  // Добавляем project_id в filters если указан projectId
  if (params.projectId) {
    body.filters = [{ name: 'id', operator: 'EQUALS', values: [params.projectId] }];
    delete body.projectId;
  }

  console.log(`[TV] ${path} →`, JSON.stringify(body).substring(0, 200));

  const res = await f(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `bearer ${apiKey}`,
      'User-Id': String(userId),
    },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  console.log(`[TV] ${res.status} ${text.substring(0, 300)}`);

  let data;
  try { data = JSON.parse(text); } catch { return { success: false, error: `Invalid JSON: ${text.substring(0, 100)}` }; }

  if (data.errors && data.errors.length > 0) {
    return { success: false, error: data.errors.map(e => e.string || e.message || JSON.stringify(e)).join('; ') };
  }

  return { success: true, result: data.result };
}

// ================================================================
//  Window
// ================================================================
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1200, minHeight: 700,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false },
    backgroundColor: '#111827', show: false,
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  if (isDev) { mainWindow.loadURL('http://localhost:5173'); mainWindow.webContents.openDevTools(); }
  else { mainWindow.loadFile(path.join(__dirname, '../dist/index.html')); }
  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(() => { createWindow(); app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); }); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// ================================================================
//  Автоматизация
// ================================================================
ipcMain.handle('start-automation', async (_, o) => {
  try {
    if (automation) await automation.stop();
    automation = new BrowserAutomation({
      onLog: (l, m) => mainWindow?.webContents.send('automation-log', { level: l, message: m }),
      onScreenshot: d => mainWindow?.webContents.send('automation-screenshot', d),
    });
    await automation.start({ rucaptchaApiKey: o.rucaptchaApiKey || null });
    return { success: true };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('stop-automation', async () => {
  try { if (automation) { await automation.stop(); automation = null; } return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('run-search-task', async (_, { profile, task, proxy, behaviorSettings }) => {
  if (!automation) return { success: false, error: 'Not started' };
  return automation.runSearchTask(profile, task, proxy, behaviorSettings);
});

ipcMain.handle('warmup-profile', async (_, { profile, sites, proxy }) => {
  if (!automation) return { success: false, error: 'Not started' };
  return automation.warmupProfile(profile, sites, proxy);
});

ipcMain.handle('run-direct-task', async (_, { profile, targetUrl, minTimeOnSite, maxTimeOnSite, proxy, behaviorSettings }) => {
  let tmpAuto = automation;
  let ownsAutomation = false;
  try {
    if (!tmpAuto) {
      tmpAuto = new BrowserAutomation({
        onLog: (l, m) => mainWindow?.webContents.send('automation-log', { level: l, message: m }),
        onScreenshot: () => {},
      });
      await tmpAuto.start({ rucaptchaApiKey: null });
      ownsAutomation = true;
    }
    return await tmpAuto.visitDirect(profile, targetUrl, minTimeOnSite || 30, maxTimeOnSite || 120, proxy, behaviorSettings || {});
  } catch (e) { return { success: false, error: e.message }; }
  finally { if (ownsAutomation && tmpAuto) { try { await tmpAuto.stop(); } catch {} } }
});

ipcMain.handle('run-referral-task', async (_, { profile, referral, proxy, behaviorSettings }) => {
  let tmpAuto = automation;
  let ownsAutomation = false;
  try {
    if (!tmpAuto) {
      tmpAuto = new BrowserAutomation({
        onLog: (l, m) => mainWindow?.webContents.send('automation-log', { level: l, message: m }),
        onScreenshot: () => {},
      });
      await tmpAuto.start({ rucaptchaApiKey: null });
      ownsAutomation = true;
    }
    return await tmpAuto.visitViaReferral(profile, referral, proxy, behaviorSettings || {});
  } catch (e) { return { success: false, error: e.message }; }
  finally { if (ownsAutomation && tmpAuto) { try { await tmpAuto.stop(); } catch {} } }
});

// ================================================================
//  Прокси
// ================================================================
ipcMain.handle('check-proxy', async (_, proxy) => {
  try { return await BrowserAutomation.checkProxy(proxy); }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('check-proxies-batch', async (_, proxies) => {
  const results = [];
  for (const p of proxies) results.push({ ...p, ...(await BrowserAutomation.checkProxy(p).catch(e => ({ success: false, error: e.message }))) });
  return { success: true, results };
});

ipcMain.handle('check-proxy-detailed', async (_, proxy) => {
  try {
    const basic = await BrowserAutomation.checkProxy(proxy);
    if (!basic.success) return basic;
    const f = await gf();
    const result = { success: true, ip: basic.ip, latency: basic.latency, country: '', city: '', region: '', org: '', timezone: '', proxyType: 'unknown', blacklisted: false };
    try {
      const geoRes = await f(`https://ipinfo.io/${basic.ip}/json`, { timeout: 10000 });
      if (geoRes.ok) { const geo = await geoRes.json(); result.country = geo.country || ''; result.city = geo.city || ''; result.region = geo.region || ''; result.org = geo.org || ''; result.timezone = geo.timezone || ''; }
    } catch {}
    try {
      const typeRes = await f(`http://ip-api.com/json/${basic.ip}?fields=status,proxy,hosting,isp,org,as`, { timeout: 10000 });
      if (typeRes.ok) { const data = await typeRes.json(); if (data.status === 'success') { if (data.hosting) result.proxyType = 'datacenter'; else if (data.proxy) result.proxyType = 'vpn'; else result.proxyType = 'residential'; result.blacklisted = !!data.proxy; if (!result.org) result.org = data.isp || data.org || ''; } }
    } catch {}
    return result;
  } catch (e) { return { success: false, error: e.message }; }
});

// ================================================================
//  RuCaptcha
// ================================================================
ipcMain.handle('get-rucaptcha-balance', async (_, apiKey) => {
  try {
    const f = await gf();
    const res = await f(`https://rucaptcha.com/res.php?key=${apiKey}&action=getbalance&json=1`, { timeout: 10000 });
    const data = await res.json();
    if (data.status === 1) return { success: true, balance: parseFloat(data.request) };
    return { success: false, error: data.request || data.error_text || 'Unknown error' };
  } catch (e) { return { success: false, error: e.message }; }
});

// ================================================================
//  WhatIsMyBrowser — UA Validation
// ================================================================
ipcMain.handle('validate-user-agent', async (_, apiKey, userAgent) => {
  try {
    const f = await gf();
    const res = await f('https://api.whatismybrowser.com/api/v2/user_agent_parse', {
      method: 'POST', headers: { 'X-API-KEY': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_agent: userAgent }), timeout: 15000,
    });
    const data = await res.json();
    if (data.result?.parse) {
      const p = data.result.parse;
      const isAbusive = p.is_abusive || false;
      let status = 'valid';
      if (isAbusive) status = 'abusive';
      else if (p.software_type !== 'Browser') status = 'invalid';
      return { success: true, status, reason: p.simple_software_string || '', details: { browser: p.software || '', browserVersion: p.software_version || '', browserFull: p.simple_software_string || '', os: p.operating_system || '', osVersion: p.operating_system_version || '', osFull: p.simple_operating_platform_string || '', engine: p.layout_engine || '', engineVersion: p.layout_engine_version || '', hardwareType: p.hardware_type || '', isAbusive } };
    }
    return { success: false, error: data.result?.message || 'Parse failed' };
  } catch (e) { return { success: false, error: e.message }; }
});

// ================================================================
//  TOPVISOR API — v3.2 ИСПРАВЛЕНО
//
//  Правильные endpoints (https://topvisor.com/api/v2-services/):
//  - Баланс:           get/bank_2/info            ← ИСПРАВЛЕНО (было get/user/balance)
//  - Проекты:          get/projects_2/projects     (с show_searchers_and_regions)
//  - Ключевые слова:   get/keywords_2/keywords     (project_id напрямую)
//  - Позиции:          get/positions_2/history      ← ИСПРАВЛЕНО (было summary)
//  - Запуск проверки:  edit/positions_2/checker/go  ← ИСПРАВЛЕНО (было get/.../start)
//
//  regions_indexes: индексы берутся из данных проекта (searchers→regions)
//  project_id: передаётся напрямую для history/keywords, через filters для checker/go
// ================================================================

// Баланс — через сервис bank_2 с запросом нужных полей
ipcMain.handle('get-topvisor-balance', async (_, userId, apiKey) => {
  try {
    const f = await gf();
    // Пробуем get/bank_2/info с fields
    const res = await f('https://api.topvisor.com/v2/json/get/bank_2/info/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `bearer ${apiKey}`, 'User-Id': String(userId) },
      body: JSON.stringify({ fields: ['balance_all', 'balance_personal', 'balance_bonus', 'balance_plan'] }),
    });
    const text = await res.text();
    console.log(`[TV] bank_2/info → ${text.substring(0, 300)}`);
    const data = JSON.parse(text);

    // Если result — объект с балансом
    if (data.result && typeof data.result === 'object' && !Array.isArray(data.result)) {
      const bal = data.result.balance_all ?? data.result.balance_personal ?? 0;
      return { success: true, balance: typeof bal === 'number' ? bal : parseFloat(bal) || 0 };
    }

    // Если result — массив с одним элементом
    if (Array.isArray(data.result) && data.result.length > 0) {
      const item = data.result[0];
      const bal = item.balance_all ?? item.balance_personal ?? 0;
      return { success: true, balance: typeof bal === 'number' ? bal : parseFloat(bal) || 0 };
    }

    // Если пустой результат — пробуем без fields
    if (Array.isArray(data.result) && data.result.length === 0) {
      const res2 = await f('https://api.topvisor.com/v2/json/get/bank_2/info/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `bearer ${apiKey}`, 'User-Id': String(userId) },
        body: JSON.stringify({}),
      });
      const text2 = await res2.text();
      console.log(`[TV] bank_2/info (no fields) → ${text2.substring(0, 300)}`);
      const data2 = JSON.parse(text2);
      if (data2.result && typeof data2.result === 'object' && !Array.isArray(data2.result)) {
        const bal2 = data2.result.balance_all ?? data2.result.balance_personal ?? 0;
        return { success: true, balance: typeof bal2 === 'number' ? bal2 : parseFloat(bal2) || 0 };
      }
      if (Array.isArray(data2.result) && data2.result.length > 0) {
        const item2 = data2.result[0];
        return { success: true, balance: parseFloat(item2.balance_all ?? item2.balance_personal ?? 0) || 0 };
      }
    }

    return { success: true, balance: 0 };
  } catch (e) { return { success: false, error: e.message }; }
});

// Список проектов — с данными searchers и regions (нужны для regions_indexes)
ipcMain.handle('topvisor-get-projects', async (_, userId, apiKey) => {
  try {
    const r = await topvisorRequest(userId, apiKey, 'get/projects_2/projects', {
      fields: ['id', 'name', 'site', 'status_positions', 'positions_percent'],
      show_searchers_and_regions: 1,
    });
    if (r.success) {
      const projects = Array.isArray(r.result) ? r.result : [];
      return { success: true, projects };
    }
    return r;
  } catch (e) { return { success: false, error: e.message }; }
});

// Ключевые слова проекта — project_id напрямую
ipcMain.handle('topvisor-get-keywords', async (_, { userId, apiKey, projectId }) => {
  try {
    const f = await gf();
    const url = 'https://api.topvisor.com/v2/json/get/keywords_2/keywords/';
    const body = { project_id: projectId, fields: ['id', 'name', 'group_id'] };
    console.log(`[TV] get/keywords_2/keywords →`, JSON.stringify(body));
    const res = await f(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `bearer ${apiKey}`, 'User-Id': String(userId) },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    console.log(`[TV] ${res.status} ${text.substring(0, 300)}`);
    const data = JSON.parse(text);
    if (data.errors && data.errors.length > 0) {
      return { success: false, error: data.errors.map(e => e.string || JSON.stringify(e)).join('; ') };
    }
    return { success: true, keywords: Array.isArray(data.result) ? data.result : [] };
  } catch (e) { return { success: false, error: e.message }; }
});

// Получение позиций — get/positions_2/history/
// v4.1: date1/date2 ВСЕГДА обязательны! type_range: 2 (до 31 дат в периоде)
ipcMain.handle('topvisor-get-positions', async (_, { userId, apiKey, projectId }) => {
  try {
    const f = await gf();
    const url = 'https://api.topvisor.com/v2/json/get/positions_2/history/';
    const today = new Date().toISOString().split('T')[0];

    const riList = [[1],[2],[3],[4],[1,2,3,4]];

    for (const ri of riList) {
      // Попытка 1: dates с конкретными датами (как в примере Topvisor API)
      // Попытка 2: date1/date2 за 30 дней
      const bodyVariants = [
        {
          project_id: String(projectId),
          regions_indexes: ri.map(String),
          dates: ['2026-05-26', '2026-06-03', today],
          show_headers: 1,
          show_exists_dates: 1,
          fields: ['id', 'name'],
          positions_fields: ['position', 'relevant_url'],
        },
        {
          project_id: String(projectId),
          regions_indexes: ri.map(String),
          date1: new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0],
          date2: today,
          show_headers: 1,
          show_exists_dates: 1,
          fields: ['id', 'name'],
          positions_fields: ['position', 'relevant_url'],
          type_range: 2,
        },
      ];

      for (const body of bodyVariants) {

        console.log(`[TV] history/ ri=${JSON.stringify(ri)} body=${JSON.stringify(body).substring(0, 200)}`);
        let res;
        try {
          res = await f(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `bearer ${apiKey}`, 'User-Id': String(userId) },
            body: JSON.stringify(body),
          });
        } catch (e) { console.log(`[TV] fetch error: ${e.message}`); continue; }

        const text = await res.text();
        let data;
        try { data = JSON.parse(text); } catch { continue; }

        if (data.errors?.length > 0) {
          const msg = data.errors.map(e => e.string || '').join('; ');
          if (msg.includes('regions_indexes')) { console.log(`[TV] ri=${JSON.stringify(ri)} invalid, skip`); break; }
          console.log(`[TV] error: ${msg}`);
          continue;
        }

        const dates = data.result?.headers?.dates || data.result?.existsDates || [];
        const kws = data.result?.keywords || [];
        let hasPos = false;
        for (const kw of kws) { if (kw.positionsData && Object.keys(kw.positionsData).length > 0) { hasPos = true; break; } }

        console.log(`[TV] ri=${JSON.stringify(ri)}: dates=${dates.length}, kws=${kws.length}, hasPos=${hasPos}`);
        // v4.2: Логируем полный первый keyword + existsDates + ВСЕ ключи result для отладки
        if (kws.length > 0 && body.dates) {
          console.log(`[TV] FULL kw[0]: ${JSON.stringify(kws[0])}`);
          console.log(`[TV] result keys: ${Object.keys(data.result || {}).join(', ')}`);
          if (data.result?.existsDates) console.log(`[TV] existsDates: ${JSON.stringify(data.result.existsDates)}`);
          if (data.result?.headers) console.log(`[TV] headers keys: ${Object.keys(data.result.headers).join(', ')}`);
          if (data.result?.headers?.dates) console.log(`[TV] headers.dates: ${JSON.stringify(data.result.headers.dates)}`);
          if (data.result?.headers?.positionsFields) console.log(`[TV] positionsFields: ${JSON.stringify(data.result.headers.positionsFields)}`);
        }

        if (dates.length > 0 || hasPos) {
          // Извлекаем даты из positionsData если dates пуст
          if (dates.length === 0 && hasPos) {
            const allDates = new Set();
            kws.forEach(kw => { if (kw.positionsData) Object.keys(kw.positionsData).forEach(k => { const d = k.split(':')[0]; if (/^\d{4}-\d{2}-\d{2}$/.test(d)) allDates.add(d); }); });
            if (!data.result.headers) data.result.headers = {};
            data.result.headers.dates = Array.from(allDates).sort();
          }
          if (kws.length > 0 && kws[0].positionsData) {
            console.log(`[TV] ✅ kw[0]: ${JSON.stringify(kws[0]).substring(0, 400)}`);
          }
          console.log(`[TV] ✅ FOUND positions! dates=${data.result.headers?.dates?.length || dates.length}`);
          return { success: true, positions: data.result };
        }
      }
    }

    return { success: true, positions: { headers: { dates: [] }, keywords: [] }, noData: true, message: 'Позиции не найдены. Запустите проверку в Topvisor и дождитесь завершения.' };
  } catch (e) { return { success: false, error: e.message }; }
});

// Запуск проверки позиций — edit/positions_2/checker/go
// v3.3: НЕ передаём regions_indexes — Topvisor проверит ВСЕ регионы проекта
ipcMain.handle('topvisor-check-positions', async (_, { userId, apiKey, projectId }) => {
  try {
    const f = await gf();
    const url = 'https://api.topvisor.com/v2/json/edit/positions_2/checker/go/';
    // Только filters с ID проекта, БЕЗ regions_indexes
    const body = {
      filters: [{ name: 'id', operator: 'EQUALS', values: [projectId] }],
    };
    console.log(`[TV] edit/positions_2/checker/go →`, JSON.stringify(body));
    const res = await f(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `bearer ${apiKey}`, 'User-Id': String(userId) },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    console.log(`[TV] ${res.status} ${text.substring(0, 300)}`);
    const data = JSON.parse(text);

    // Если есть ошибки — проверяем не связаны ли с regions
    if (data.errors && data.errors.length > 0) {
      const nonRegionErrors = data.errors.filter(e => !(e.string || '').includes('regions_indexes'));
      if (nonRegionErrors.length > 0) {
        return { success: false, error: nonRegionErrors.map(e => e.string || JSON.stringify(e)).join('; ') };
      }
      // Если ошибка только про regions — считаем успешным (проверка запущена для доступных)
    }

    return { success: true, projectsIds: data.result?.projectsIds || data.result?.projectIds || [projectId] };
  } catch (e) { return { success: false, error: e.message }; }
});

// ================================================================
//  Cookies
// ================================================================
ipcMain.handle('get-profile-cookies-info', async (_, id) => {
  try {
    const f = path.join(app.getPath('userData'), 'profile-storage', `${id}.json`);
    if (!fs.existsSync(f)) return { success: true, count: 0, domains: 0, size: 0 };
    const raw = fs.readFileSync(f, 'utf8'); const c = JSON.parse(raw);
    return { success: true, count: c.length, domains: new Set(c.map(x => x.domain).filter(Boolean)).size, size: Buffer.byteLength(raw) };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('clear-profile-cookies', async (_, id) => {
  try { const f = path.join(app.getPath('userData'), 'profile-storage', `${id}.json`); if (fs.existsSync(f)) fs.unlinkSync(f); return { success: true }; }
  catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('get-app-path', () => ({ dataDir: app.getPath('userData'), userDataPath: app.getPath('userData') }));

// ================================================================
//  Файлы
// ================================================================
ipcMain.handle('openFileDialog', async (_, o) => {
  try {
    const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: o?.filters || [{ name: 'All Files', extensions: ['*'] }] });
    if (r.canceled || !r.filePaths.length) return { success: false, canceled: true };
    const content = fs.readFileSync(r.filePaths[0], 'utf8');
    return { success: true, content, path: r.filePaths[0] };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('saveFileDialog', async (_, content, defaultName) => {
  try {
    const r = await dialog.showSaveDialog(mainWindow, { defaultPath: defaultName });
    if (r.canceled || !r.filePath) return { success: false, canceled: true };
    fs.writeFileSync(r.filePath, content, 'utf8');
    return { success: true, path: r.filePath };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('save-file', async (_, filename, content) => {
  try {
    const dir = path.join(app.getPath('userData'), 'data');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const fp = path.join(dir, filename);
    fs.writeFileSync(fp, content, 'utf8');
    return { success: true, path: fp };
  } catch (e) { return { success: false, error: e.message }; }
});

ipcMain.handle('load-file', async (_, filename) => {
  try {
    const fp = path.join(app.getPath('userData'), 'data', filename);
    if (!fs.existsSync(fp)) return { success: false, error: 'File not found' };
    return { success: true, content: fs.readFileSync(fp, 'utf8') };
  } catch (e) { return { success: false, error: e.message }; }
});

// ================================================================
//  Antidetect check
// ================================================================
ipcMain.handle('check-antidetect', async (_, { profile, proxy }) => {
  let tmpAuto = automation;
  let ownsAutomation = false;
  try {
    if (!tmpAuto) {
      tmpAuto = new BrowserAutomation({
        onLog: (l, m) => mainWindow?.webContents.send('automation-log', { level: l, message: m }),
        onScreenshot: () => {},
      });
      await tmpAuto.start({ rucaptchaApiKey: null });
      ownsAutomation = true;
    }
    const br = await tmpAuto.openBrowser(proxy);
    const pg = await tmpAuto.openPage(br, profile, proxy);
    const results = {};

    // Sannysoft
    try {
      await pg.goto('https://bot.sannysoft.com/', { waitUntil: 'networkidle2', timeout: 30000 });
      await new Promise(r => setTimeout(r, 5000));
      const screenshot = await pg.screenshot({ encoding: 'base64', type: 'png' });
      const score = await pg.evaluate(() => {
        const rows = document.querySelectorAll('table tr');
        let pass = 0, fail = 0, total = 0;
        rows.forEach(r => {
          const cells = r.querySelectorAll('td');
          if (cells.length >= 2) {
            total++;
            const val = cells[cells.length - 1].textContent?.trim();
            if (cells[cells.length - 1].className?.includes('passed') || val === 'passed') pass++;
            else fail++;
          }
        });
        return { pass, fail, total };
      }).catch(() => null);
      results.sannysoft = screenshot;
      results.sannysoftScore = score;
    } catch {}

    await pg.close().catch(() => {});
    await br.close().catch(() => {});
    return { success: true, results };
  } catch (e) { return { success: false, error: e.message }; }
  finally { if (ownsAutomation && tmpAuto) { try { await tmpAuto.stop(); } catch {} } }
});
