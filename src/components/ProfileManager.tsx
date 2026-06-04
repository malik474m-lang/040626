import React, { useState, useEffect } from 'react';
import { useAppStore } from '../store/appStore';
import {
  Users, Trash2, Upload, Wand2, Play, Square, Timer,
  Cookie, Unlock, Shield, Loader2, Download, FileText, FileJson, Copy, X, Check
} from 'lucide-react';

const getElectronAPI = (): any => {
  if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) return (window as any).electronAPI;
  return null;
};

export const ProfileManager: React.FC = () => {
  const {
    profiles, proxies, behaviorSettings, warmupStatus, apiSettings,
    removeProfile, updateProfile, importUserAgents, generateProfiles, clearProfiles,
    releaseFromSandbox, startWarmupForProfiles, stopWarmup, addLog,
  } = useAppStore();

  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [genCount, setGenCount] = useState(5);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [uaChecking, setUaChecking] = useState(false);
  const [uaCheckProgress, setUaCheckProgress] = useState('');
  const [adChecking, setAdChecking] = useState(false);
  const [adResults, setAdResults] = useState<any>(null);
  const [adProfileId, setAdProfileId] = useState<string | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportSelectedIds, setExportSelectedIds] = useState<Set<string>>(new Set());
  const [exportCopied, setExportCopied] = useState(false);

  // === Импорт из файла (.txt / .json) ===
  const handleImportFromFile = async (format: 'txt' | 'json') => {
    const api = getElectronAPI();
    if (!api) { addLog({ level: 'warn', message: '⚠️ Импорт из файла доступен только в Desktop версии' }); return; }
    try {
      const filters = format === 'json'
        ? [{ name: 'JSON файлы', extensions: ['json'] }, { name: 'Все файлы', extensions: ['*'] }]
        : [{ name: 'Текстовые файлы', extensions: ['txt'] }, { name: 'Все файлы', extensions: ['*'] }];
      const result = await api.openFileDialog({ filters });
      if (result.canceled) return;
      if (!result.success) { addLog({ level: 'error', message: `❌ ${result.error}` }); return; }

      let uaLines: string[] = [];
      if (format === 'json') {
        try {
          const parsed = JSON.parse(result.content);
          if (Array.isArray(parsed)) {
            uaLines = parsed.map((item: any) => typeof item === 'string' ? item : item.userAgent || item.ua || '').filter(Boolean);
          } else if (parsed.profiles && Array.isArray(parsed.profiles)) {
            uaLines = parsed.profiles.map((p: any) => p.userAgent || p.ua || '').filter(Boolean);
          } else if (parsed.userAgents && Array.isArray(parsed.userAgents)) {
            uaLines = parsed.userAgents.filter(Boolean);
          }
        } catch { addLog({ level: 'error', message: '❌ Невалидный JSON' }); return; }
      } else {
        uaLines = result.content.split('\n').map((l: string) => l.trim()).filter(Boolean);
      }

      if (uaLines.length === 0) { addLog({ level: 'error', message: '❌ Файл не содержит User-Agent строк' }); return; }
      importUserAgents(uaLines.join('\n'));
      addLog({ level: 'success', message: `📂 Импортировано ${uaLines.length} UA из ${result.path}` });
    } catch (e: any) { addLog({ level: 'error', message: `❌ ${e.message}` }); }
  };

  // === Экспорт ===
  const getExportProfiles = () => {
    if (exportSelectedIds.size > 0) return profiles.filter(p => exportSelectedIds.has(p.id));
    return profiles;
  };

  const toggleExportSelect = (id: string) => {
    setExportSelectedIds(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  };

  const selectAllExport = () => {
    if (exportSelectedIds.size === profiles.length) setExportSelectedIds(new Set());
    else setExportSelectedIds(new Set(profiles.map(p => p.id)));
  };

  const exportToClipboard = () => {
    const data = getExportProfiles().map(p => p.userAgent).join('\n');
    navigator.clipboard.writeText(data);
    setExportCopied(true);
    setTimeout(() => setExportCopied(false), 2000);
    addLog({ level: 'success', message: `📋 Скопировано ${getExportProfiles().length} UA в буфер` });
  };

  const exportToTxt = async () => {
    const api = getElectronAPI();
    const data = getExportProfiles().map(p => p.userAgent).join('\n');
    if (api) {
      const result = await api.saveFileDialog(data, `useragents-${new Date().toISOString().slice(0, 10)}.txt`);
      if (result?.success) addLog({ level: 'success', message: `💾 Экспорт: ${result.path}` });
    } else {
      const blob = new Blob([data], { type: 'text/plain' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = url; a.download = `useragents-${new Date().toISOString().slice(0, 10)}.txt`; a.click(); URL.revokeObjectURL(url);
      addLog({ level: 'success', message: `💾 Экспорт: ${getExportProfiles().length} UA в .txt` });
    }
  };

  const exportToJson = async () => {
    const api = getElectronAPI();
    const exportProfiles = getExportProfiles();
    const exportData = {
      version: '2.0', exportedAt: new Date().toISOString(), count: exportProfiles.length,
      userAgents: exportProfiles.map(p => p.userAgent),
      profiles: exportProfiles.map(p => ({
        id: p.id, userAgent: p.userAgent, resolution: p.resolution, language: p.language,
        platform: p.platform, status: p.status, warmupCount: p.warmupCount, totalVisits: p.totalVisits,
      })),
    };
    const json = JSON.stringify(exportData, null, 2);
    if (api) {
      const result = await api.saveFileDialog(json, `profiles-${new Date().toISOString().slice(0, 10)}.json`);
      if (result?.success) addLog({ level: 'success', message: `💾 Экспорт: ${result.path}` });
    } else {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = url; a.download = `profiles-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(url);
      addLog({ level: 'success', message: `💾 Экспорт: ${exportProfiles.length} профилей в .json` });
    }
    setShowExportModal(false);
  };

  const handleCheckAntidetect = async (profileId: string) => {
    const api = getElectronAPI();
    if (!api) { addLog({ level: 'warn', message: '⚠️ Доступно только в Desktop версии' }); return; }
    const profile = profiles.find(p => p.id === profileId);
    if (!profile) return;
    const proxy = profile.proxyId ? proxies.find(p => p.id === profile.proxyId) : null;

    setAdChecking(true);
    setAdProfileId(profileId);
    setAdResults(null);
    addLog({ level: 'info', message: `🔍 Антидетект проверка: ${profile.userAgent.substring(0, 40)}...` });

    try {
      const result = await api.checkAntidetect({
        profile: { id: profile.id, userAgent: profile.userAgent, resolution: profile.resolution, language: profile.language },
        proxy: proxy ? { address: proxy.address, port: proxy.port, login: proxy.login, password: proxy.password, type: proxy.type } : null,
      });
      if (result.success) {
        setAdResults(result.results);
        const score = result.results.sannysoftScore;
        addLog({ level: 'success', message: `✅ Антидетект: sannysoft ${score?.pass || 0}/${score?.total || 0} pass` });
      } else {
        addLog({ level: 'error', message: `❌ Антидетект: ${result.error}` });
      }
    } catch (e: any) {
      addLog({ level: 'error', message: `❌ ${e.message}` });
    }
    setAdChecking(false);
  };

  const handleCheckUA = async () => {
    if (!apiSettings.whatismybrowserApiKey || !apiSettings.whatismybrowserEnabled) {
      addLog({ level: 'error', message: 'Включите WhatIsMyBrowser API в разделе API и введите ключ' });
      return;
    }
    const api = getElectronAPI();
    if (!api) {
      addLog({ level: 'warn', message: '⚠️ Доступно только в Desktop версии' });
      return;
    }
    setUaChecking(true);
    addLog({ level: 'info', message: `🔍 Проверка ${profiles.length} UA...` });
    let valid = 0, abusive = 0, invalid = 0;
    for (let i = 0; i < profiles.length; i++) {
      const p = profiles[i];
      setUaCheckProgress(`${i + 1}/${profiles.length}`);
      try {
        const result = await api.validateUserAgent(apiSettings.whatismybrowserApiKey, p.userAgent);
        if (result.success) {
          updateProfile(p.id, {
            validation: {
              status: result.status as 'valid' | 'outdated' | 'abusive' | 'invalid',
              reason: result.reason,
              details: result.details,
              checkedAt: Date.now(),
            },
          });
          if (result.status === 'valid') valid++;
          else if (result.status === 'abusive') abusive++;
          else invalid++;
        }
      } catch {}
    }
    setUaChecking(false);
    setUaCheckProgress('');
    addLog({ level: 'success', message: `✅ UA проверены: ${valid} valid, ${abusive} abusive, ${invalid} invalid` });
  };

  const [, setTick] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const eligibleProfileIds = profiles
    .filter(p => p.warmupCount < behaviorSettings.warmupSitesCount && p.status !== 'working' && p.status !== 'sandbox')
    .map(p => p.id);

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    if (selectedIds.size === eligibleProfileIds.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(eligibleProfileIds));
  };

  const handleImport = () => {
    if (!importText.trim()) return;
    importUserAgents(importText);
    setImportText('');
    setShowImportModal(false);
  };

  const handleStartWarmup = () => {
    const ids = Array.from(selectedIds);
    startWarmupForProfiles(ids);
  };

  const getStatusBadge = (status: string) => {
    const map: Record<string, { color: string; label: string }> = {
      new: { color: 'bg-gray-500/20 text-gray-400', label: 'Новый' },
      warming: { color: 'bg-orange-500/20 text-orange-400', label: 'Нагул' },
      sandbox: { color: 'bg-yellow-500/20 text-yellow-400', label: 'Песочница' },
      ready: { color: 'bg-emerald-500/20 text-emerald-400', label: 'Готов' },
      working: { color: 'bg-blue-500/20 text-blue-400', label: 'Работает' },
    };
    const s = map[status] || map.new;
    return <span className={`text-xs px-2 py-0.5 rounded-full ${s.color}`}>{s.label}</span>;
  };

  const getProxyLabel = (proxyId: string | null) => {
    if (!proxyId) return <span className="text-gray-600 text-xs">—</span>;
    const proxy = proxies.find(p => p.id === proxyId);
    return proxy ? <span className="text-purple-400 text-xs font-mono">{proxy.address}:{proxy.port}</span> : <span className="text-red-400 text-xs">удалён</span>;
  };

  const formatRemaining = (ms: number) => {
    if (ms <= 0) return 'Готов';
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    const h = Math.floor(m / 60);
    if (h > 0) return `${h}ч ${m % 60}м`;
    if (m > 0) return `${m}м ${s % 60}с`;
    return `${s}с`;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-blue-400" />
            Профили User-Agent
          </h1>
          <p className="text-gray-400 text-sm mt-1">Управление профилями для имитации реальных пользователей</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowImportModal(true)} className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg text-sm">
            <Upload className="w-4 h-4" /> Импорт
          </button>
          {profiles.length > 0 && (
            <button onClick={() => { setShowExportModal(true); setExportSelectedIds(new Set()); }} className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-600 text-white px-3 py-2 rounded-lg text-sm">
              <Download className="w-4 h-4" /> Экспорт
            </button>
          )}
          <div className="flex items-center gap-1">
            <input type="number" value={genCount} onChange={e => setGenCount(Math.max(1, parseInt(e.target.value) || 1))} min={1} max={100} className="w-16 bg-gray-700 border border-gray-600 rounded-lg px-2 py-2 text-white text-sm text-center focus:outline-none" />
            <button onClick={() => generateProfiles(genCount)} className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3 py-2 rounded-lg text-sm">
              <Wand2 className="w-4 h-4" /> Генерация
            </button>
          </div>
          {profiles.length > 0 && (
            <button onClick={handleCheckUA} disabled={uaChecking || profiles.length === 0}
              className="flex items-center gap-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-50 text-emerald-400 px-3 py-2 rounded-lg text-sm">
              {uaChecking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
              {uaChecking ? `UA ${uaCheckProgress}` : 'Проверить UA'}
            </button>
          )}
          {profiles.length > 0 && (
            <button onClick={clearProfiles} className="flex items-center gap-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-400 px-3 py-2 rounded-lg text-sm">
              <Trash2 className="w-4 h-4" /> Очистить
            </button>
          )}
        </div>
      </div>

      {profiles.length > 0 && (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={selectAll} className="text-xs text-gray-400 hover:text-white px-2 py-1 bg-gray-700 rounded">
              {selectedIds.size === eligibleProfileIds.length ? 'Снять все' : 'Выбрать все'}
            </button>
            <span className="text-xs text-gray-500">Выбрано: {selectedIds.size}</span>
          </div>
          {!warmupStatus.isRunning ? (
            <button onClick={handleStartWarmup} disabled={selectedIds.size === 0}
              className="flex items-center gap-1.5 bg-orange-600 hover:bg-orange-500 disabled:bg-gray-700 disabled:text-gray-500 text-white px-4 py-2 rounded-lg text-sm">
              <Play className="w-4 h-4" /> Запустить нагул
            </button>
          ) : (
            <button onClick={stopWarmup} className="flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white px-4 py-2 rounded-lg text-sm">
              <Square className="w-4 h-4" /> Остановить нагул
            </button>
          )}
        </div>
      )}

      {profiles.length === 0 ? (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-12 text-center">
          <Users className="w-12 h-12 text-gray-700 mx-auto mb-3" />
          <p className="text-gray-400 font-medium">Нет профилей</p>
          <p className="text-gray-600 text-sm mt-1">Импортируйте User-Agent строки или сгенерируйте профили</p>
        </div>
      ) : (
        <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-700/50">
                <th className="w-10 px-3 py-3"></th>
                <th className="text-left px-3 py-3 text-gray-400 font-medium">User-Agent</th>
                <th className="text-left px-3 py-3 text-gray-400 font-medium">Прокси</th>
                <th className="text-left px-3 py-3 text-gray-400 font-medium">Cookies</th>
                <th className="text-left px-3 py-3 text-gray-400 font-medium">Нагул</th>
                <th className="text-left px-3 py-3 text-gray-400 font-medium">Статус</th>
                <th className="text-left px-3 py-3 text-gray-400 font-medium">UA</th>
                <th className="text-left px-3 py-3 text-gray-400 font-medium">Действия</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map(profile => {
                const isEligible = eligibleProfileIds.includes(profile.id);
                const isSelected = selectedIds.has(profile.id);
                const hasData = profile.cookies.length > 0 || (profile.diskCookiesCount || 0) > 0;
                const isSandbox = profile.status === 'sandbox' && profile.sandboxUntil;
                const remaining = isSandbox ? profile.sandboxUntil! - Date.now() : 0;

                return (
                  <tr key={profile.id} className="border-b border-gray-700/30 hover:bg-gray-700/20">
                    <td className="px-3 py-3 text-center">
                      <input type="checkbox" checked={isSelected} onChange={() => toggleSelect(profile.id)}
                        disabled={!isEligible || warmupStatus.isRunning}
                        className="rounded border-gray-600 bg-gray-700 text-blue-500 disabled:opacity-30" />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5">
                        {hasData && <Cookie className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        <span className="text-white text-xs font-mono truncate max-w-xs">
                          {profile.userAgent.length > 55 ? profile.userAgent.slice(0, 55) + '...' : profile.userAgent}
                        </span>
                      </div>
                      <div className="flex gap-2 mt-0.5">
                        <span className="text-gray-600 text-xs">{profile.language}</span>
                        <span className="text-gray-600 text-xs">{profile.platform}</span>
                        <span className="text-gray-600 text-xs">{profile.resolution}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3">{getProxyLabel(profile.proxyId)}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1">
                        <Cookie className="w-3 h-3 text-gray-500" />
                        <span className="text-white text-xs">{profile.cookies.length}</span>
                        {(profile.diskCookiesCount || 0) > 0 && (
                          <span className="text-gray-500 text-xs">+{profile.diskCookiesCount} 💾</span>
                        )}
                      </div>
                      <span className={`text-xs ${(profile.totalVisits || 0) > 0 ? 'text-emerald-400' : 'text-gray-600'}`}>
                        {profile.totalVisits || 0} визитов
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="text-xs text-gray-400">{profile.warmupCount}/{behaviorSettings.warmupSitesCount}</span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="space-y-1">
                        {getStatusBadge(profile.status)}
                        {isSandbox && (
                          <div className="text-xs">
                            {remaining > 0 ? (
                              <span className="text-yellow-400 flex items-center gap-1">
                                <Timer className="w-3 h-3" />
                                {formatRemaining(remaining)}
                              </span>
                            ) : (
                              <span className="text-emerald-400">Готов к выходу</span>
                            )}
                          </div>
                        )}
                        {profile.lastUsed && profile.status !== 'sandbox' && (
                          <span className="text-gray-600 text-xs block">
                            {new Date(profile.lastUsed).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      {profile.validation ? (
                        <div className="space-y-0.5">
                          <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                            profile.validation.status === 'valid' ? 'bg-emerald-500/20 text-emerald-400' :
                            profile.validation.status === 'abusive' ? 'bg-red-500/20 text-red-400' :
                            profile.validation.status === 'outdated' ? 'bg-yellow-500/20 text-yellow-400' :
                            'bg-gray-500/20 text-gray-400'
                          }`}>
                            {profile.validation.status === 'valid' ? '✅' :
                             profile.validation.status === 'abusive' ? '❌' :
                             profile.validation.status === 'outdated' ? '⚠️' : '❓'}
                            {' '}{profile.validation.status}
                          </span>
                          {profile.validation.details && (
                            <p className="text-gray-600 text-xs truncate max-w-[120px]" title={profile.validation.reason}>
                              {profile.validation.details.browser} {profile.validation.details.os}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-700 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex gap-1">
                        {profile.status === 'sandbox' && (
                          <button onClick={() => releaseFromSandbox(profile.id)} className="p-1.5 hover:bg-gray-700 rounded text-gray-400 hover:text-emerald-400" title="Выпустить из песочницы">
                            <Unlock className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button onClick={() => handleCheckAntidetect(profile.id)}
                          disabled={adChecking}
                          className="p-1.5 hover:bg-gray-700 rounded text-gray-400 hover:text-cyan-400 disabled:opacity-30"
                          title="Проверить антидетект">
                          {adChecking && adProfileId === profile.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Shield className="w-3.5 h-3.5" />}
                        </button>
                        <button onClick={() => removeProfile(profile.id)} className="p-1.5 hover:bg-gray-700 rounded text-gray-400 hover:text-red-400">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showImportModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowImportModal(false)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-lg space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between"><h3 className="text-white font-semibold text-lg">Импорт User-Agent</h3><button onClick={() => setShowImportModal(false)} className="text-gray-500 hover:text-white"><X className="w-5 h-5" /></button></div>

            {/* Загрузка из файла */}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => handleImportFromFile('txt')} className="flex items-center gap-2 bg-gray-700 hover:bg-gray-600 text-gray-200 px-4 py-3 rounded-lg text-sm transition-all">
                <FileText className="w-5 h-5 text-blue-400" /><div className="text-left"><div>Загрузить .txt</div><div className="text-xs text-gray-500">одна строка = один UA</div></div>
              </button>
              <button onClick={() => handleImportFromFile('json')} className="flex items-center gap-2 bg-gray-700 hover:bg-gray-600 text-gray-200 px-4 py-3 rounded-lg text-sm transition-all">
                <FileJson className="w-5 h-5 text-emerald-400" /><div className="text-left"><div>Загрузить .json</div><div className="text-xs text-gray-500">массив или {`{profiles:[...]}`}</div></div>
              </button>
            </div>

            <div className="border-t border-gray-700 pt-4">
              <label className="text-sm text-gray-400 block mb-1">Или вставьте вручную (по одной на строку)</label>
              <textarea value={importText} onChange={e => setImportText(e.target.value)} rows={6}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:border-blue-500 focus:outline-none font-mono resize-none"
                placeholder="Mozilla/5.0 (Windows NT 10.0; Win64; x64) ..." />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowImportModal(false)} className="px-4 py-2 text-gray-400 hover:text-white text-sm">Отмена</button>
              <button onClick={handleImport} disabled={!importText.trim()} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-sm">Импортировать</button>
            </div>
          </div>
        </div>
      )}

      {/* Экспорт модалка */}
      {showExportModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowExportModal(false)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl p-6 w-full max-w-2xl max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4"><h3 className="text-white font-semibold text-lg">Экспорт профилей</h3><button onClick={() => setShowExportModal(false)} className="text-gray-500 hover:text-white"><X className="w-5 h-5" /></button></div>

            {/* Выбор профилей */}
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <button onClick={selectAllExport} className="text-xs text-gray-400 hover:text-white px-2 py-1 bg-gray-700 rounded">
                  {exportSelectedIds.size === profiles.length ? 'Снять все' : 'Выбрать все'}
                </button>
                <span className="text-xs text-gray-500">
                  {exportSelectedIds.size > 0 ? `Выбрано: ${exportSelectedIds.size}` : `Все профили (${profiles.length})`}
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto max-h-[40vh] border border-gray-700 rounded-lg mb-4">
              <table className="w-full text-xs">
                <thead className="bg-gray-900 sticky top-0"><tr>
                  <th className="w-8 px-2 py-2"></th>
                  <th className="text-left px-2 py-2 text-gray-500">User-Agent</th>
                  <th className="text-left px-2 py-2 text-gray-500 w-20">Статус</th>
                  <th className="text-left px-2 py-2 text-gray-500 w-16">Визиты</th>
                </tr></thead>
                <tbody>
                  {profiles.map(p => (
                    <tr key={p.id} className={`border-b border-gray-700/30 hover:bg-gray-700/20 cursor-pointer ${exportSelectedIds.has(p.id) ? 'bg-blue-500/10' : ''}`}
                      onClick={() => toggleExportSelect(p.id)}>
                      <td className="px-2 py-1.5 text-center">
                        <input type="checkbox" checked={exportSelectedIds.size === 0 || exportSelectedIds.has(p.id)} onChange={() => toggleExportSelect(p.id)}
                          className="rounded border-gray-600 bg-gray-700 text-blue-500" />
                      </td>
                      <td className="px-2 py-1.5 font-mono text-gray-300 truncate max-w-xs" title={p.userAgent}>{p.userAgent.substring(0, 60)}...</td>
                      <td className="px-2 py-1.5">{getStatusBadge(p.status)}</td>
                      <td className="px-2 py-1.5 text-gray-400">{p.totalVisits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Кнопки экспорта */}
            <div className="space-y-2">
              <p className="text-xs text-gray-500">Будет экспортировано: <span className="text-white font-semibold">{getExportProfiles().length}</span> профилей</p>
              <div className="grid grid-cols-3 gap-2">
                <button onClick={exportToClipboard} className="flex items-center justify-center gap-2 bg-gray-700 hover:bg-gray-600 text-gray-200 py-2.5 rounded-lg text-sm transition-all">
                  {exportCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  {exportCopied ? 'Скопировано!' : 'В буфер'}
                </button>
                <button onClick={exportToTxt} className="flex items-center justify-center gap-2 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 py-2.5 rounded-lg text-sm transition-all">
                  <FileText className="w-4 h-4" /> Сохранить .txt
                </button>
                <button onClick={exportToJson} className="flex items-center justify-center gap-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 py-2.5 rounded-lg text-sm transition-all">
                  <FileJson className="w-4 h-4" /> Сохранить .json
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {adResults && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={() => setAdResults(null)}>
          <div className="bg-gray-800 border border-gray-700 rounded-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b border-gray-700 flex items-center justify-between">
              <h3 className="text-white font-semibold text-lg flex items-center gap-2">
                <Shield className="w-5 h-5 text-cyan-400" />
                Результат антидетект проверки
              </h3>
              <div className="flex items-center gap-3">
                {adResults.sannysoftScore && (
                  <div className={`px-3 py-1 rounded-full text-sm font-bold ${
                    adResults.sannysoftScore.fail === 0 ? 'bg-emerald-500/20 text-emerald-400' :
                    adResults.sannysoftScore.fail <= 3 ? 'bg-yellow-500/20 text-yellow-400' :
                    'bg-red-500/20 text-red-400'
                  }`}>
                    {adResults.sannysoftScore.fail === 0 ? '✅' : adResults.sannysoftScore.fail <= 3 ? '⚠️' : '❌'}
                    {' '}Sannysoft: {adResults.sannysoftScore.pass}/{adResults.sannysoftScore.total} pass
                  </div>
                )}
                <button onClick={() => setAdResults(null)} className="text-gray-400 hover:text-white text-xl">✕</button>
              </div>
            </div>

            <div className="p-4 space-y-4">
              {adResults.sannysoft && (
                <div>
                  <h4 className="text-white text-sm font-medium mb-2 flex items-center gap-2">
                    🤖 bot.sannysoft.com
                    {adResults.sannysoftScore && (
                      <span className="text-xs text-gray-500">
                        ({adResults.sannysoftScore.pass} pass / {adResults.sannysoftScore.fail} fail)
                      </span>
                    )}
                  </h4>
                  <img src={`data:image/png;base64,${adResults.sannysoft}`} alt="sannysoft" className="w-full rounded-lg border border-gray-700" />
                </div>
              )}

              {adResults.pixelscan && (
                <div>
                  <h4 className="text-white text-sm font-medium mb-2">🔍 pixelscan.net</h4>
                  <img src={`data:image/png;base64,${adResults.pixelscan}`} alt="pixelscan" className="w-full rounded-lg border border-gray-700" />
                </div>
              )}

              {adResults.creepjs && (
                <div>
                  <h4 className="text-white text-sm font-medium mb-2">👁️ CreepJS</h4>
                  <img src={`data:image/png;base64,${adResults.creepjs}`} alt="creepjs" className="w-full rounded-lg border border-gray-700" />
                </div>
              )}

              {!adResults.sannysoft && !adResults.pixelscan && !adResults.creepjs && (
                <p className="text-gray-500 text-center py-8">Нет результатов. Возможно браузер не смог открыть сайты проверки.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
