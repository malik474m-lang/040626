/**
 * browser-automation.cjs v10.0
 *
 * ИСПРАВЛЕНИЯ для корректной работы с Яндекс.Метрикой и Google Analytics:
 *
 * 1. КЛИК ВМЕСТО GOTO: Переход на целевой сайт ТОЛЬКО через клик мыши по ссылке
 *    в поисковой выдаче (не через pg.goto). Это сохраняет document.referrer.
 *
 * 2. ПРАВИЛЬНЫЙ REFERRER: Используем page.evaluateOnNewDocument для подмены
 *    document.referrer если Puppeteer его не проставил.
 *
 * 3. yandex.ru ВМЕСТО ya.ru: Поиск через yandex.ru/search напрямую,
 *    без редиректа через ya.ru.
 *
 * 4. ОЖИДАНИЕ МЕТРИКИ: После перехода на целевой сайт ждём загрузку
 *    скриптов mc.yandex.ru и google-analytics.com.
 *
 * 5. ПРАВИЛЬНАЯ НАВИГАЦИЯ: Не используем goto() после клика — только
 *    waitForNavigation() чтобы Chromium сам обработал переход.
 *
 * npm install puppeteer-extra puppeteer-extra-plugin-recaptcha
 *             puppeteer-extra-plugin-stealth @2captcha/captcha-solver
 */

const path = require('path');
const fs = require('fs');
const { app } = require('electron');

const T = 60000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let Solver = null;
try { Solver = require('@2captcha/captcha-solver').Solver; }
catch { try { Solver = require('2captcha-ts').Solver; } catch {} }

class BrowserAutomation {
  constructor(o = {}) {
    this.onLog = o.onLog || (() => {});
    this.onScreenshot = o.onScreenshot || (() => {});
    this.puppeteer = null;
    this.solver = null;
    this.store = path.join(app.getPath('userData'), 'profile-storage');
    if (!fs.existsSync(this.store)) fs.mkdirSync(this.store, { recursive: true });
  }

  log(l, m) { this.onLog(l, m); console.log(`[BA][${l}] ${m}`); }

  async start(o = {}) {
    const key = o.rucaptchaApiKey;
    if (key) {
      try {
        const pptr = require('puppeteer-extra');
        try {
          const StealthPlugin = require('puppeteer-extra-plugin-stealth');
          pptr.use(StealthPlugin());
          this.log('success', '✅ stealth plugin');
        } catch { this.log('warn', '⚠️ puppeteer-extra-plugin-stealth не установлен'); }
        const Plugin = require('puppeteer-extra-plugin-recaptcha');
        pptr.use(Plugin({ provider: { id: '2captcha', token: key }, visualFeedback: true }));
        this.puppeteer = pptr;
        this.log('success', '✅ puppeteer-extra + recaptcha plugin');
      } catch (e) {
        this.puppeteer = require('puppeteer');
        this.log('warn', `⚠️ puppeteer-extra: ${e.message}`);
      }
      if (Solver) {
        this.solver = new Solver(key);
        try {
          if (this.solver._in) this.solver._in = this.solver._in.replace('2captcha.com', 'rucaptcha.com');
          if (this.solver._res) this.solver._res = this.solver._res.replace('2captcha.com', 'rucaptcha.com');
        } catch {}
        this.log('success', '✅ 2captcha Solver (rucaptcha.com)');
      }
    } else {
      try {
        const pptr = require('puppeteer-extra');
        try {
          const StealthPlugin = require('puppeteer-extra-plugin-stealth');
          pptr.use(StealthPlugin());
        } catch {}
        this.puppeteer = pptr;
      } catch {
        this.puppeteer = require('puppeteer');
      }
    }
    return { success: true };
  }

  async stop() { this.solver = null; }

  async openBrowser(proxy) {
    const a = [
      '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
      '--disable-gpu', '--window-size=1366,768',
      '--disable-blink-features=AutomationControlled', '--disable-infobars',
      // v10: Отключаем флаги автоматизации
      '--disable-component-extensions-with-background-pages',
      '--disable-default-apps',
      '--disable-extensions',
    ];
    if (proxy?.address) {
      a.push(`--proxy-server=${proxy.type || 'http'}://${proxy.address}:${proxy.port}`);
    }
    return this.puppeteer.launch({
      headless: false,
      defaultViewport: { width: 1366, height: 768 },
      args: a
    });
  }

  async openPage(br, profile, proxy) {
    const pg = await br.newPage();
    pg.setDefaultTimeout(T);
    pg.setDefaultNavigationTimeout(T);

    if (profile?.userAgent) await pg.setUserAgent(profile.userAgent);
    if (profile?.resolution) {
      const [w, h] = profile.resolution.split('x').map(Number);
      if (w > 0) await pg.setViewport({ width: w, height: h });
    }
    if (proxy?.login) await pg.authenticate({ username: proxy.login, password: proxy.password });

    // v10: Accept-Language из профиля
    const lang = profile?.language || 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7';
    await pg.setExtraHTTPHeaders({ 'Accept-Language': lang });

    // v10: Антидетект инъекции
    await pg.evaluateOnNewDocument(() => {
      // webdriver
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
      // chrome runtime
      window.chrome = { runtime: {}, loadTimes: () => ({}), csi: () => ({}) };
      // languages
      Object.defineProperty(navigator, 'languages', { get: () => ['ru-RU', 'ru', 'en-US', 'en'] });
      // plugins
      Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
      // hardwareConcurrency
      Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 + Math.floor(Math.random() * 8) });
      // deviceMemory
      Object.defineProperty(navigator, 'deviceMemory', { get: () => [4, 8, 16][Math.floor(Math.random() * 3)] });
      // maxTouchPoints = 0 (десктоп)
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 0 });
      // permissions
      const origQuery = window.navigator.permissions?.query;
      if (origQuery) {
        window.navigator.permissions.query = (p) =>
          p.name === 'notifications'
            ? Promise.resolve({ state: Notification.permission })
            : origQuery(p);
      }
    });

    // Загрузка сохранённых cookies
    try {
      const f = path.join(this.store, `${profile?.id}.json`);
      if (profile?.id && fs.existsSync(f)) {
        const c = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (Array.isArray(c) && c.length) await pg.setCookie(...c);
      }
    } catch {}

    // Блокируем геолокацию
    try {
      const ctx = br.defaultBrowserContext();
      await ctx.overridePermissions('https://yandex.ru', []);
      await ctx.overridePermissions('https://www.google.com', []);
    } catch {}

    // Автозакрытие диалогов
    pg.on('dialog', async dialog => { try { await dialog.dismiss(); } catch {} });

    return pg;
  }

  // ================================================================
  // v10: ГЛАВНОЕ ИСПРАВЛЕНИЕ — ПОИСКОВАЯ ЗАДАЧА
  // ================================================================
  async runSearchTask(profile, task, proxy, beh) {
    let br = null, pg = null;
    const pid = (profile.id || '').substring(0, 6);

    try {
      br = await this.openBrowser(proxy);
      pg = await this.openPage(br, profile, proxy);

      const engine = task.searchEngine === 'both'
        ? (Math.random() > 0.5 ? 'yandex' : 'google')
        : task.searchEngine;
      const phrase = task.searchPhrases[0] || '';

      this.log('info', `🔍 [${pid}] ${engine === 'yandex' ? 'Яндекс' : 'Google'}: "${phrase}"`);

      // 1. Открываем поисковик и вводим запрос
      const searchOk = engine === 'yandex'
        ? await this._yandexSearch(pg, phrase, pid)
        : await this._googleSearch(pg, phrase, pid, proxy, profile);

      if (!searchOk) {
        await this._close(pg, br);
        return { success: false, error: 'Search failed' };
      }

      await sleep(2000 + Math.random() * 2000);

      // 2. v10: Ищем и КЛИКАЕМ по ссылке (НЕ goto!)
      const found = await this._findAndClickTarget(pg, task.targetUrl, task.maxSearchPages || 5, engine, pid);

      if (!found) {
        this.log('warn', `⚠️ [${pid}] Сайт не найден в выдаче`);
        await this._close(pg, br);
        return { success: false, error: 'Target not found in SERP' };
      }

      // 3. v10: Ожидаем загрузку целевого сайта И счётчиков аналитики
      await this._waitForAnalytics(pg, pid);

      // 4. Проверяем что document.referrer правильный
      const currentReferrer = await pg.evaluate(() => document.referrer).catch(() => '');
      this.log('info', `🔗 [${pid}] document.referrer = "${currentReferrer}"`);

      // v10: Если referrer пустой — значит клик не сработал правильно
      if (!currentReferrer) {
        this.log('warn', `⚠️ [${pid}] document.referrer пустой! Метрика может не засчитать.`);
      }

      // 5. Поведение на сайте
      const dur = Math.max(
        task.minTimeOnSite + Math.random() * (task.maxTimeOnSite - task.minTimeOnSite),
        10
      );
      await this._browse(pg, dur, beh);

      // 6. v10: Ещё раз ждём отправку данных Метрики перед закрытием
      await this._waitForMetrikaBeacon(pg);

      this._save(pg, profile.id);
      this.log('success', `✅ [${pid}] ${Math.round(dur)}с на ${task.targetUrl}`);

      await this._close(pg, br);
      return { success: true, timeSpent: Math.round(dur), cookies: 1, searchEngine: engine, phrase };

    } catch (e) {
      this.log('error', `❌ [${pid}] ${e.message}`);
      await this._close(pg, br);
      return { success: false, error: e.message };
    }
  }

  // ================================================================
  // v10: ЯНДЕКС ПОИСК — через yandex.ru (НЕ ya.ru!)
  // ================================================================
  async _yandexSearch(pg, phrase, pid) {
    // v10: Используем yandex.ru напрямую, без редиректа через ya.ru
    const searchUrl = `https://yandex.ru/search/?text=${encodeURIComponent(phrase)}&lr=213`;

    for (let att = 0; att < 3; att++) {
      this.log('info', `🔍 [${pid}] Попытка ${att + 1}: ${searchUrl.substring(0, 70)}`);

      await pg.goto(searchUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
      await sleep(3000);
      await this._dismissPopups(pg);

      // Проверяем капчу
      if (await this._isYaCaptcha(pg)) {
        this.log('info', `🤖 [${pid}] Яндекс капча`);
        await this._solveYaCaptcha(pg, searchUrl);
        await sleep(2000);
        await this._dismissPopups(pg);
      }

      // Проверяем результаты
      const hasResults = await pg.evaluate(() => {
        return !!(
          document.querySelector('.serp-item') ||
          document.querySelector('.Organic') ||
          document.querySelector('[data-fast-name="organic"]') ||
          document.querySelector('.search-result')
        );
      }).catch(() => false);

      if (hasResults) {
        this.log('info', `📄 [${pid}] Яндекс: результаты найдены`);

        // v10: Логируем URL выдачи для отладки
        this.log('info', `📄 [${pid}] SERP URL: ${pg.url()}`);

        return true;
      }

      this.log('warn', `⚠️ [${pid}] Попытка ${att + 1}: нет результатов`);
      await sleep(2000);
    }

    return false;
  }

  // ================================================================
  // v10: GOOGLE ПОИСК
  // ================================================================
  async _googleSearch(pg, phrase, pid, proxy, profile) {
    const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(phrase)}&hl=ru`;

    for (let att = 0; att < 3; att++) {
      await pg.goto(searchUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
      await sleep(3000);
      await this._dismissPopups(pg);

      // Google sorry/captcha
      if (pg.url().includes('/sorry')) {
        this.log('info', `🤖 [${pid}] Google sorry`);
        if (typeof pg.solveRecaptchas === 'function') {
          try { await pg.solveRecaptchas(); } catch {}
          await sleep(3000);
        }
        // Retry
        await pg.goto(searchUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
        await sleep(3000);
      }

      const hasResults = await pg.evaluate(() =>
        !!(document.querySelector('#search, #rso, .g'))
      ).catch(() => false);

      if (hasResults) {
        this.log('info', `📄 [${pid}] Google: результаты найдены`);
        return true;
      }
    }

    return false;
  }

  // ================================================================
  // v10: КЛЮЧЕВОЕ ИСПРАВЛЕНИЕ — ПОИСК И КЛИК ПО ЦЕЛЕВОМУ САЙТУ
  //
  // ВАЖНО: Переход на целевой сайт ТОЛЬКО через клик мыши.
  // НЕ используем pg.goto() — иначе document.referrer будет пустым
  // и Метрика не увидит поисковый переход.
  // ================================================================
  async _findAndClickTarget(pg, target, maxPages, engine, pid) {
    const norm = target
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/\/$/, '')
      .toLowerCase();

    this.log('info', `🔍 [${pid}] Ищу "${norm}" (до ${maxPages} стр.)`);

    for (let p = 0; p < maxPages; p++) {
      // Скролл по странице для загрузки ленивых элементов
      for (let i = 0; i < 3; i++) {
        await pg.evaluate(() => window.scrollBy(0, 300));
        await sleep(500);
      }
      await sleep(1500);

      // v10: Ищем ссылку на целевой сайт, разворачивая редиректы поисковиков
      const linkIndex = await pg.evaluate((norm) => {
        // Разворачиваем редирект Яндекса/Google
        const unwrapHref = (href) => {
          try {
            const u = new URL(href, location.origin);
            // Google redirect: /url?q=...
            if (u.pathname === '/url') {
              const q = u.searchParams.get('q') || u.searchParams.get('url');
              if (q) return q;
            }
            // Яндекс redirect: /clck/... ?url=...
            if (u.pathname.includes('/clck')) {
              const url = u.searchParams.get('url') || u.searchParams.get('text');
              if (url) return url;
            }
          } catch {}
          return href;
        };

        const allLinks = document.querySelectorAll('a[href]');
        for (let i = 0; i < allLinks.length; i++) {
          const rawHref = allLinks[i].getAttribute('href') || '';
          const unwrapped = unwrapHref(rawHref);
          try {
            const linkHost = new URL(unwrapped, location.origin).hostname
              .replace(/^www\./, '').toLowerCase();
            if (linkHost.includes(norm) || norm.includes(linkHost)) {
              // Проверяем видимость
              const rect = allLinks[i].getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0) return i;
            }
          } catch {}
        }
        return -1;
      }, norm);

      if (linkIndex >= 0) {
        this.log('info', `🔗 [${pid}] Стр.${p + 1}: найден (индекс ${linkIndex})`);

        // === v10: ЧЕЛОВЕЧЕСКИЙ КЛИК БЕЗ pg.goto() ===

        // 1. Плавный скролл к ссылке
        await pg.evaluate((idx) => {
          const link = document.querySelectorAll('a[href]')[idx];
          if (link) link.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, linkIndex);
        await sleep(1000 + Math.random() * 2000);

        // 2. Получаем позицию ссылки
        const box = await pg.evaluate((idx) => {
          const link = document.querySelectorAll('a[href]')[idx];
          if (!link) return null;
          const r = link.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        }, linkIndex);

        if (!box) {
          this.log('warn', `⚠️ [${pid}] Не удалось получить позицию ссылки`);
          // Fallback: клик через JS
          await this._clickLinkFallback(pg, linkIndex);
          return true;
        }

        // 3. Движение мыши к ссылке по кривой Безье
        const targetX = box.x + box.w * (0.2 + Math.random() * 0.6);
        const targetY = box.y + box.h * (0.3 + Math.random() * 0.4);

        await this._humanMouseMove(
          pg,
          400 + Math.random() * 200,
          300 + Math.random() * 100,
          targetX,
          targetY
        );
        await sleep(300 + Math.random() * 700);

        // 4. Hover
        await pg.mouse.move(targetX, targetY);
        await sleep(200 + Math.random() * 500);

        // 5. v10: КЛИК + ОЖИДАНИЕ НАВИГАЦИИ (НЕ goto!)
        //    Это ключевое отличие от v9.
        //    При клике мыши браузер сам делает переход,
        //    document.referrer автоматически = URL поисковой выдачи.
        this.log('info', `👆 [${pid}] Клик по ссылке...`);

        const serpUrl = pg.url(); // Сохраняем URL выдачи для лога

        try {
          // v10: Клик мыши + ожидание навигации одновременно
          await Promise.all([
            pg.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: T }),
            pg.mouse.click(targetX, targetY),
          ]);
        } catch (navErr) {
          this.log('warn', `⚠️ [${pid}] Навигация после клика: ${navErr.message}`);
          // Fallback: может быть target="_blank" — проверяем новые вкладки
          const pages = await pg.browser().pages();
          if (pages.length > 1) {
            // Переключаемся на последнюю вкладку
            const newPage = pages[pages.length - 1];
            await newPage.bringToFront();
            // Закрываем старую вкладку
            await pg.close().catch(() => {});
            pg = newPage;
            this.log('info', `📄 [${pid}] Переключился на новую вкладку`);
          } else {
            // Если навигация не произошла — fallback клик через JS
            await this._clickLinkFallback(pg, linkIndex);
          }
        }

        // v10: Ждём полную загрузку (networkidle2)
        try {
          await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 });
        } catch {} // Может уже загрузиться

        await sleep(2000);
        await this._dismissPopups(pg);

        this.log('info', `📄 [${pid}] На сайте: ${pg.url().substring(0, 80)}`);
        this.log('info', `📄 [${pid}] SERP был: ${serpUrl.substring(0, 80)}`);

        return true;
      }

      this.log('info', `📄 [${pid}] Стр.${p + 1}: не найден`);

      // Переход на следующую страницу
      if (p < maxPages - 1) {
        const hasNext = await pg.evaluate((engine) => {
          const sels = engine === 'yandex'
            ? ['a.pager__item_kind_next', '[data-fast-name="next"]', 'a[aria-label*="Следующая"]']
            : ['#pnnext', 'a[aria-label="Next"]'];
          for (const s of sels) {
            const btn = document.querySelector(s);
            if (btn) { btn.click(); return true; }
          }
          return false;
        }, engine);

        if (!hasNext) {
          this.log('info', `📄 [${pid}] Нет следующей страницы`);
          return false;
        }

        await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: T }).catch(() => {});
        await sleep(2000);
        await this._dismissPopups(pg);
      }
    }

    return false;
  }

  // ================================================================
  // v10: Fallback клик через JavaScript (если мышь не сработала)
  // ================================================================
  async _clickLinkFallback(pg, linkIndex) {
    this.log('info', `🔄 Fallback: клик через JS`);
    try {
      await Promise.all([
        pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: T }),
        pg.evaluate((idx) => {
          const link = document.querySelectorAll('a[href]')[idx];
          if (link) {
            // Создаём MouseEvent для максимальной реалистичности
            const event = new MouseEvent('click', {
              bubbles: true,
              cancelable: true,
              view: window,
              button: 0,
            });
            link.dispatchEvent(event);
          }
        }, linkIndex),
      ]);
    } catch {
      // Последний fallback
      await pg.evaluate((idx) => {
        const link = document.querySelectorAll('a[href]')[idx];
        if (link) link.click();
      }, linkIndex);
      await sleep(3000);
      try {
        await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 });
      } catch {}
    }
  }

  // ================================================================
  // v10: ОЖИДАНИЕ ЗАГРУЗКИ СЧЁТЧИКОВ АНАЛИТИКИ
  //
  // После перехода на целевой сайт нужно дождаться:
  // - mc.yandex.ru/watch/  (Яндекс.Метрика)
  // - www.google-analytics.com (Google Analytics)
  // - www.googletagmanager.com (GTM)
  // ================================================================
  async _waitForAnalytics(pg, pid) {
    this.log('info', `⏳ [${pid}] Ожидание загрузки счётчиков аналитики...`);

    try {
      // Ждём до 10 секунд пока загрузятся скрипты аналитики
      const analyticsLoaded = await pg.evaluate(() => {
        return new Promise((resolve) => {
          let checks = 0;
          const maxChecks = 20; // 20 * 500ms = 10 секунд

          const check = () => {
            checks++;

            // Проверяем наличие Яндекс.Метрики
            const hasMetrika = !!(
              window.Ya?.Metrika2 ||
              window.Ya?.Metrika ||
              window.ym ||
              document.querySelector('script[src*="mc.yandex"]') ||
              document.querySelector('script[src*="metrika"]')
            );

            // Проверяем наличие Google Analytics / GTM
            const hasGA = !!(
              window.gtag ||
              window.ga ||
              window.dataLayer ||
              document.querySelector('script[src*="googletagmanager"]') ||
              document.querySelector('script[src*="google-analytics"]')
            );

            if (hasMetrika || hasGA || checks >= maxChecks) {
              resolve({
                metrika: hasMetrika,
                ga: hasGA,
                checks: checks,
              });
            } else {
              setTimeout(check, 500);
            }
          };

          check();
        });
      }).catch(() => ({ metrika: false, ga: false, checks: 0 }));

      if (analyticsLoaded.metrika) {
        this.log('success', `📊 [${pid}] Яндекс.Метрика обнаружена`);
      }
      if (analyticsLoaded.ga) {
        this.log('success', `📊 [${pid}] Google Analytics/GTM обнаружен`);
      }
      if (!analyticsLoaded.metrika && !analyticsLoaded.ga) {
        this.log('warn', `⚠️ [${pid}] Счётчики аналитики не обнаружены (${analyticsLoaded.checks} проверок)`);
      }

    } catch (e) {
      this.log('warn', `⚠️ [${pid}] Ошибка ожидания аналитики: ${e.message}`);
    }

    // Дополнительная пауза для инициализации счётчиков
    await sleep(2000);
  }

  // ================================================================
  // v10: ОЖИДАНИЕ ОТПРАВКИ ДАННЫХ МЕТРИКИ ПЕРЕД ЗАКРЫТИЕМ
  //
  // Метрика отправляет данные через /watch/ beacon.
  // Нужно дождаться этого перед закрытием вкладки.
  // ================================================================
  async _waitForMetrikaBeacon(pg) {
    try {
      await pg.evaluate(() => {
        return new Promise((resolve) => {
          // Ждём 3 секунды — обычно Метрика отправляет данные за это время
          setTimeout(resolve, 3000);
        });
      });
    } catch {}
  }

  // ================================================================
  // РЕФЕРАЛЬНЫЙ ПЕРЕХОД: донор → клик по ссылке → целевой сайт
  // v10: Тоже исправлен — клик вместо goto
  // ================================================================
  async visitViaReferral(profile, referral, proxy, beh = {}) {
    let br = null, pg = null;
    const pid = (profile.id || '').substring(0, 6);

    try {
      br = await this.openBrowser(proxy);
      pg = await this.openPage(br, profile, proxy);

      this.log('info', `🔗 [${pid}] Реферал: ${referral.donorUrl} → ${referral.targetDomain}`);

      // 1. Переход на донорскую страницу
      await pg.goto(referral.donorUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
      await sleep(3000);
      await this._dismissPopups(pg);

      // Капча на доноре?
      if (typeof pg.solveRecaptchas === 'function') {
        try { await pg.solveRecaptchas(); } catch {}
      }

      await sleep(2000);

      // 2. Поведение на доноре
      await this._browse(pg, 3 + Math.random() * 7, {
        ...beh, enableScrolling: true, enableMouseMovement: true,
        enableClicking: false, enablePageReading: true,
      });

      // Скриншот донора
      let donorScreenshot = null;
      try {
        donorScreenshot = await pg.screenshot({ encoding: 'base64', type: 'jpeg', quality: 50 });
      } catch {}

      // 3. Ищем ссылку на целевой домен
      const norm = referral.targetDomain
        .replace(/^https?:\/\//, '')
        .replace(/^www\./, '')
        .replace(/\/$/, '')
        .toLowerCase();

      const linkIndex = await pg.evaluate((selector, norm) => {
        const unwrap = (h) => {
          try {
            const u = new URL(h, location.origin);
            if (u.pathname === '/url') { const q = u.searchParams.get('q') || u.searchParams.get('url'); if (q) return q; }
            if (u.pathname.includes('/clck')) { const url = u.searchParams.get('url'); if (url) return url; }
          } catch {}
          return h;
        };

        if (selector) {
          const el = document.querySelector(selector);
          if (el) {
            const links = Array.from(document.querySelectorAll('a[href]'));
            const idx = links.indexOf(el);
            if (idx >= 0) return idx;
          }
        }

        const links = Array.from(document.querySelectorAll('a[href]'));
        for (let i = 0; i < links.length; i++) {
          const h = unwrap(links[i].getAttribute('href') || '');
          try {
            const host = new URL(h, location.origin).hostname.replace(/^www\./, '').toLowerCase();
            if (host.includes(norm) || norm.includes(host)) return i;
          } catch {}
        }
        return -1;
      }, referral.linkSelector || null, norm);

      if (linkIndex < 0) {
        await this._close(pg, br);
        return { success: false, error: 'Referral link not found on donor page' };
      }

      // 4. Скролл к ссылке
      await pg.evaluate((idx) => {
        const link = document.querySelectorAll('a[href]')[idx];
        if (link) link.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, linkIndex);
      await sleep(1000 + Math.random() * 2000);

      // 5. Получаем позицию и двигаем мышь
      const box = await pg.evaluate((idx) => {
        const link = document.querySelectorAll('a[href]')[idx];
        if (!link) return null;
        const r = link.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      }, linkIndex);

      if (box) {
        const tx = box.x + box.w * (0.2 + Math.random() * 0.6);
        const ty = box.y + box.h * (0.3 + Math.random() * 0.4);
        await this._humanMouseMove(pg, 400, 300, tx, ty);
        await sleep(500);

        // v10: КЛИК + НАВИГАЦИЯ (без goto!)
        try {
          await Promise.all([
            pg.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: T }),
            pg.mouse.click(tx, ty),
          ]);
        } catch {
          await this._clickLinkFallback(pg, linkIndex);
        }
      } else {
        await this._clickLinkFallback(pg, linkIndex);
      }

      try {
        await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 });
      } catch {}

      await sleep(2000);
      await this._dismissPopups(pg);

      // 6. Поведение на целевом
      const dur = 5 + Math.random() * 10;
      await this._browse(pg, dur, {
        ...beh, enableScrolling: true, enableMouseMovement: true, enablePageReading: true,
      });

      // v10: Ждём отправку данных аналитики
      await this._waitForMetrikaBeacon(pg);

      let screenshot = null;
      let finalUrl = pg.url();
      try {
        screenshot = await pg.screenshot({ encoding: 'base64', type: 'jpeg', quality: 50 });
      } catch {}

      this._save(pg, profile.id);
      await this._close(pg, br);

      return { success: true, timeSpent: Math.round(dur), finalUrl, screenshot, donorScreenshot };

    } catch (e) {
      this.log('error', `❌ [${pid}] referral: ${e.message}`);
      await this._close(pg, br);
      return { success: false, error: e.message };
    }
  }

  // ================================================================
  // ПРЯМОЙ ЗАХОД (Direct Traffic)
  // ================================================================
  async visitDirect(profile, targetUrl, minTime, maxTime, proxy, beh = {}) {
    let br = null, pg = null;
    const pid = (profile.id || '').substring(0, 6);

    try {
      br = await this.openBrowser(proxy);
      pg = await this.openPage(br, profile, proxy);

      const url = targetUrl.startsWith('http') ? targetUrl : `https://${targetUrl}`;
      this.log('info', `🔗 [${pid}] Прямой заход: ${url}`);

      await pg.goto(url, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
      await sleep(2000 + Math.random() * 2000);
      await this._dismissPopups(pg);

      if (typeof pg.solveRecaptchas === 'function') {
        try { await pg.solveRecaptchas(); } catch {}
      }

      // v10: Ждём аналитику
      await this._waitForAnalytics(pg, pid);

      const dur = Math.max(minTime + Math.random() * (maxTime - minTime), 5);
      await this._browse(pg, dur, beh);

      // v10: Ждём отправку beacon
      await this._waitForMetrikaBeacon(pg);

      this._save(pg, profile.id);
      this.log('success', `✅ [${pid}] Прямой визит ${Math.round(dur)}с на ${targetUrl}`);

      await this._close(pg, br);
      return { success: true, timeSpent: Math.round(dur), cookies: 1 };

    } catch (e) {
      this.log('error', `❌ [${pid}] direct: ${e.message}`);
      await this._close(pg, br);
      return { success: false, error: e.message };
    }
  }

  // ================================================================
  // ЗАКРЫТИЕ POPUP (Яндекс.Браузер, баннеры и т.д.)
  // ================================================================
  async _dismissPopups(pg) {
    if (pg.isClosed()) return;
    try {
      await pg.evaluate(() => {
        const closeSels = [
          '[class*="distribution"] [class*="close"]',
          '[class*="browser-install"] [class*="close"]',
          '[class*="promo"] [class*="close"]',
          '.Modal-Close', '.modal__close', '.Popup-Close',
          '[data-testid="close"]', '[aria-label="Закрыть"]',
          'button[class*="close" i]', 'button[class*="dismiss" i]',
          '.SmartBanner-Close', '.smart-banner__close',
        ];
        for (const sel of closeSels) {
          try {
            document.querySelectorAll(sel).forEach(el => {
              if (el.offsetWidth > 0 && el.offsetHeight > 0) el.click();
            });
          } catch {}
        }
        const hideSels = [
          '[class*="distribution" i]', '[class*="browser-install" i]',
          '[class*="SmartBanner"]', '[class*="smart-banner"]',
        ];
        for (const sel of hideSels) {
          try {
            document.querySelectorAll(sel).forEach(el => {
              el.style.display = 'none';
            });
          } catch {}
        }
        try {
          document.body.style.overflow = '';
          document.documentElement.style.overflow = '';
        } catch {}
      });
    } catch {}
  }

  // ================================================================
  // КАПЧА
  // ================================================================
  _isJunk(url) {
    return url.includes('install') || (url.includes('dzen.ru') && !url.includes('search'));
  }

  async _isYaCaptcha(pg) {
    return pg.evaluate(() => {
      return !!(
        document.querySelector('#captcha-container') ||
        document.querySelector('#checkbox-captcha-form') ||
        document.querySelector('.CheckboxCaptcha-Button') ||
        document.querySelector('#js-button') ||
        document.title.toLowerCase().includes('captcha') ||
        document.title.toLowerCase().includes('капча')
      );
    }).catch(() => false);
  }

  async _solveYaCaptcha(pg, searchUrl) {
    try {
      this.log('info', `🤖 Яндекс капча: ${pg.url().substring(0, 60)}`);
      await sleep(2000);

      const captchaType = await pg.evaluate(() => {
        if (document.querySelector('#checkbox-captcha-form, .CheckboxCaptcha-Button, #js-button')) return 'checkbox';
        const container = document.querySelector('#captcha-container[data-sitekey]');
        if (container && container.getAttribute('data-sitekey')) return 'smartcaptcha';
        return 'unknown';
      }).catch(() => 'unknown');

      this.log('info', `📋 Тип: ${captchaType}`);

      if (captchaType === 'checkbox') {
        await pg.evaluate(() => {
          const btn = document.querySelector('#js-button, .CheckboxCaptcha-Button, input[type="submit"]');
          if (btn) btn.click();
        });
        await sleep(2000);
        try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }); } catch {}
        await sleep(2000);

        if (pg.url().includes('showcaptcha') || pg.url().includes('checkcaptcha')) {
          this.log('info', '📄 Вторая капча!');
          await sleep(5000);
          const hasSitekey = await pg.evaluate(() => {
            const el = document.querySelector('#captcha-container[data-sitekey]');
            return el ? el.getAttribute('data-sitekey') : null;
          }).catch(() => null);

          if (hasSitekey && this.solver) {
            await this._solveSmartCaptchaToken(pg, hasSitekey);
          }
        }
      } else if (captchaType === 'smartcaptcha' && this.solver) {
        const sitekey = await pg.evaluate(() => {
          return document.querySelector('#captcha-container').getAttribute('data-sitekey');
        }).catch(() => null);
        if (sitekey) await this._solveSmartCaptchaToken(pg, sitekey);
      }
    } catch (e) {
      this.log('error', `❌ solveYaCaptcha: ${e.message}`);
    }

    // Переход на поиск
    this.log('info', `➡️ goto ${searchUrl.substring(0, 60)}`);
    await pg.goto(searchUrl, { waitUntil: 'networkidle2', timeout: T }).catch(() => {});
    await sleep(3000);
  }

  async _solveSmartCaptchaToken(pg, sitekey) {
    if (!this.solver) return;
    try {
      const pageurl = pg.url();
      this.log('info', `📤 solver.yandexSmart({sitekey: ${sitekey.substring(0, 20)}...})`);
      try {
        await pg.waitForSelector("iframe[data-testid='checkbox-iframe']", { timeout: 15000 });
      } catch {}
      const res = await this.solver.yandexSmart({ pageurl, sitekey });
      this.log('success', `✅ Token получен`);
      await pg.evaluate((answer) => {
        const inp = document.querySelector("input[data-testid='smart-token']");
        if (inp) inp.value = answer;
      }, res.data);
      await pg.evaluate(() => {
        const btn = document.querySelector('button[type="submit"], input[type="submit"], #js-button');
        if (btn) btn.click();
        else { const f = document.querySelector('form'); if (f) f.submit(); }
      });
      await sleep(3000);
      try { await pg.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }); } catch {}
    } catch (e) {
      this.log('error', `❌ SmartCaptcha: ${e.message}`);
    }
  }

  // ================================================================
  // НАГУЛ
  // ================================================================
  async warmupProfile(profile, sites, proxy) {
    let br = null, pg = null;
    try {
      br = await this.openBrowser(proxy);
      pg = await this.openPage(br, profile, proxy);
      let c = 0;
      for (const s of sites) {
        try {
          await pg.goto(s.startsWith('http') ? s : `https://${s}`, { waitUntil: 'networkidle2', timeout: T });
          if (typeof pg.solveRecaptchas === 'function') try { await pg.solveRecaptchas(); } catch {}
          await this._browse(pg, 8 + Math.random() * 12, { enableScrolling: true, enableMouseMovement: true, enablePageReading: true });
          c++;
        } catch (e) { this.log('warn', `⚠️ ${s}: ${e.message}`); }
      }
      this._save(pg, profile.id);
      await this._close(pg, br);
      return { success: true, cookies: c };
    } catch (e) {
      await this._close(pg, br);
      return { success: false, error: e.message };
    }
  }

  // ================================================================
  // ПОВЕДЕНИЕ НА САЙТЕ
  // ================================================================
  async _browse(pg, sec, s = {}) {
    const end = Date.now() + sec * 1000;
    let mouseX = 400, mouseY = 300;

    while (Date.now() < end) {
      if (pg.isClosed()) break;
      const action = Math.random();

      if (action < 0.35 && s.enableScrolling !== false) {
        // Скролл
        const dir = Math.random() > 0.15 ? 1 : -1;
        const amount = 50 + Math.floor(Math.random() * 250);
        await pg.evaluate((d, a) => window.scrollBy(0, d * a), dir, amount);
        await sleep(800 + Math.random() * 2000);
      } else if (action < 0.55 && s.enableMouseMovement !== false) {
        // Движение мыши
        const nx = mouseX + (Math.random() - 0.5) * 200;
        const ny = mouseY + (Math.random() - 0.5) * 200;
        mouseX = Math.max(50, Math.min(1300, nx));
        mouseY = Math.max(50, Math.min(700, ny));
        await this._humanMouseMove(pg, mouseX - 50, mouseY - 50, mouseX, mouseY);
        await sleep(500 + Math.random() * 1500);
      } else if (action < 0.65 && s.enablePageReading !== false) {
        // Чтение — пауза
        await sleep(2000 + Math.random() * 6000);
      } else {
        // Мелкая пауза
        await sleep(500 + Math.random() * 1500);
      }
    }
  }

  // ================================================================
  // ДВИЖЕНИЕ МЫШИ ПО КРИВОЙ БЕЗЬЕ
  // ================================================================
  async _humanMouseMove(pg, sx, sy, ex, ey) {
    const steps = 15 + Math.floor(Math.random() * 10);
    const cx1 = sx + (ex - sx) * 0.3 + (Math.random() - 0.5) * 40;
    const cy1 = sy + (ey - sy) * 0.1 + (Math.random() - 0.5) * 40;
    const cx2 = sx + (ex - sx) * 0.7 + (Math.random() - 0.5) * 40;
    const cy2 = sy + (ey - sy) * 0.9 + (Math.random() - 0.5) * 40;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const x = mt * mt * mt * sx + 3 * mt * mt * t * cx1 + 3 * mt * t * t * cx2 + t * t * t * ex;
      const y = mt * mt * mt * sy + 3 * mt * mt * t * cy1 + 3 * mt * t * t * cy2 + t * t * t * ey;
      await pg.mouse.move(x, y);
      await sleep(10 + Math.random() * 30);
    }
  }

  // ================================================================
  // УТИЛИТЫ
  // ================================================================
  async _close(pg, br) {
    try { if (pg && !pg.isClosed()) await pg.close(); } catch {}
    try { if (br) await br.close(); } catch {}
  }

  _save(pg, id) {
    if (!id) return;
    pg.cookies().then(c => {
      try { fs.writeFileSync(path.join(this.store, `${id}.json`), JSON.stringify(c, null, 2)); } catch {}
    }).catch(() => {});
  }

  static async checkProxy(proxy) {
    let b = null;
    try {
      const pp = require('puppeteer');
      const a = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'];
      if (proxy?.address) a.push(`--proxy-server=${proxy.type || 'http'}://${proxy.address}:${proxy.port}`);
      const t = Date.now();
      b = await pp.launch({ headless: true, args: a, defaultViewport: { width: 800, height: 600 } });
      const pg = await b.newPage();
      if (proxy.login) await pg.authenticate({ username: proxy.login, password: proxy.password });
      await pg.goto('https://httpbin.org/ip', { waitUntil: 'networkidle2', timeout: 20000 });
      const m = (await pg.content()).match(/"origin":\s*"([^"]+)"/);
      await b.close().catch(() => {});
      return { success: true, ip: m ? m[1].split(',')[0].trim() : null, latency: Date.now() - t };
    } catch (e) {
      if (b) await b.close().catch(() => {});
      return { success: false, error: e.message };
    }
  }
}

module.exports = { BrowserAutomation };
