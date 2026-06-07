import React, { useEffect, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { BarChart3, RefreshCw, Loader2, AlertTriangle, ChevronDown, ChevronUp, Globe, TrendingUp, TrendingDown, Minus, Info, Search, Play, Key } from 'lucide-react';
const getElectronAPI = (): any => { if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) return (window as any).electronAPI; return null; };
interface Project { id: number; name: string; site: string; searchers?: any[]; status_positions?: number; positions_percent?: number; }
interface PositionData { id?: number; name?: string; keyword?: string; positionsData?: Record<string, any>; }
export const TopvisorPanel: React.FC = () => {
  const { apiSettings, addLog, setActiveTab } = useAppStore();
  const [loading, setLoading] = useState(false); const [balance, setBalance] = useState<number | null>(null); const [balanceError, setBalanceError] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]); const [projectsLoading, setProjectsLoading] = useState(false); const [projectsError, setProjectsError] = useState<string | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null); const [positions, setPositions] = useState<PositionData[]>([]); const [positionDates, setPositionDates] = useState<string[]>([]);
  const [positionsLoading, setPositionsLoading] = useState(false); const [checkingPositions, setCheckingPositions] = useState(false); const [expandedProject, setExpandedProject] = useState<number | null>(null);
  const [keywords, setKeywords] = useState<any[]>([]);
  const api = getElectronAPI(); const isElectron = !!api;
  const isConfigured = apiSettings.topvisorEnabled && apiSettings.topvisorApiKey && apiSettings.topvisorUserId;
  const loadBalance = async () => { if (!isElectron || !isConfigured) return; setLoading(true); setBalanceError(null); try { const r = await api.getTopvisorBalance(apiSettings.topvisorUserId, apiSettings.topvisorApiKey); if (r?.success) { setBalance(typeof r.balance === 'number' ? r.balance : parseFloat(r.balance) || 0); } else { setBalanceError(r?.error || 'Ошибка'); } } catch (e: any) { setBalanceError(e?.message); } finally { setLoading(false); } };
  const loadProjects = async () => { if (!isElectron || !isConfigured) return; setProjectsLoading(true); setProjectsError(null); try { const r = await api.topvisorGetProjects(apiSettings.topvisorUserId, apiSettings.topvisorApiKey); if (r?.success) { setProjects(Array.isArray(r.projects) ? r.projects : []); } else { setProjectsError(r?.error || 'Не удалось загрузить'); } } catch (e: any) { setProjectsError(e?.message); } finally { setProjectsLoading(false); } };
  // v3.9: region indexes определяет бэкенд автоматически

  const loadPositions = async (project: Project) => {
    if (!isElectron || !isConfigured) return;
    setSelectedProject(project); setPositionsLoading(true); setExpandedProject(project.id);
    try {
      try { const kw = await api.topvisorGetKeywords({ userId: apiSettings.topvisorUserId, apiKey: apiSettings.topvisorApiKey, projectId: project.id }); if (kw?.success) setKeywords(Array.isArray(kw.keywords) ? kw.keywords : []); } catch {}
      // v3.9: Только projectId — бэкенд сам перебирает все regions_indexes
      const r = await api.topvisorGetPositions({ userId: apiSettings.topvisorUserId, apiKey: apiSettings.topvisorApiKey, projectId: project.id });
      if (r?.success && r.positions) {
        // Если бэкенд сказал что данных нет
        if (r.noData) {
          setPositions([]); setPositionDates([]);
          addLog({ level: 'warn', message: `⚠️ ${r.message || 'Нет данных. Нажмите "Проверить".'}` });
        } else {
          const pd = r.positions;
          let kp: PositionData[] = [];
          if (pd.keywords && Array.isArray(pd.keywords)) kp = pd.keywords;
          else if (Array.isArray(pd)) kp = pd;
          let dates: string[] = [];
          if (pd.headers?.dates) dates = pd.headers.dates;
          else if (pd.existsDates) dates = pd.existsDates;
          else { const allDates = new Set<string>(); kp.forEach((k: any) => { if (k.positionsData) Object.keys(k.positionsData).forEach(key => { const d = key.split(':')[0]; if (/^\d{4}-\d{2}-\d{2}$/.test(d)) allDates.add(d); }); }); dates = Array.from(allDates).sort(); }
          setPositionDates(dates); setPositions(kp);
          addLog({ level: 'success', message: `✅ Позиции: ${kp.length} слов, ${dates.length} дат` });
        }
      } else {
        setPositions([]); setPositionDates([]);
        if (r?.error) addLog({ level: 'error', message: `❌ ${r.error}` });
      }
    } catch (e: any) { setPositions([]); setPositionDates([]); addLog({ level: 'error', message: `❌ ${e?.message}` }); }
    finally { setPositionsLoading(false); }
  };
  const startPositionCheck = async (project: Project) => {
    if (!isElectron || !isConfigured) return;
    setCheckingPositions(true);
    try {
      addLog({ level: 'info', message: `🔍 Запуск проверки позиций для ${project.name}...` });
      const r = await api.topvisorCheckPositions({ userId: apiSettings.topvisorUserId, apiKey: apiSettings.topvisorApiKey, projectId: project.id });
      if (r?.success) {
        addLog({ level: 'success', message: `✅ Проверка запущена! Ожидайте 1-5 минут...` });
        // v3.6: Поллинг — каждые 15 секунд проверяем status_positions проекта
        addLog({ level: 'info', message: `⏳ Ожидание завершения проверки...` });
        let attempts = 0;
        const maxAttempts = 40; // 40 × 15с = 10 минут макс
        const pollInterval = setInterval(async () => {
          attempts++;
          try {
            const pr = await api.topvisorGetProjects(apiSettings.topvisorUserId, apiSettings.topvisorApiKey);
            if (pr?.success) {
              const proj = (pr.projects || []).find((p: any) => p.id === project.id);
              if (proj) {
                const status = proj.status_positions;
                const percent = proj.positions_percent || 0;
                // status: 0=idle, 1=queued, 2=checking, 3=done
                if (status === 2) {
                  addLog({ level: 'info', message: `⏳ Проверка: ${percent}%` });
                } else if (status === 0 && attempts > 2) {
                  // Проверка завершена (вернулся в idle)
                  clearInterval(pollInterval);
                  addLog({ level: 'success', message: `✅ Проверка завершена! Загружаю позиции...` });
                  setCheckingPositions(false);
                  await loadPositions(project);
                  loadBalance();
                  return;
                }
              }
            }
          } catch {}
          if (attempts >= maxAttempts) {
            clearInterval(pollInterval);
            addLog({ level: 'warn', message: `⏹ Таймаут ожидания. Нажмите "Позиции" вручную.` });
            setCheckingPositions(false);
          }
        }, 15000);
      } else {
        addLog({ level: 'error', message: `❌ ${r?.error}` });
        setCheckingPositions(false);
      }
    } catch (e: any) {
      addLog({ level: 'error', message: `❌ ${e?.message}` });
      setCheckingPositions(false);
    }
  };
  useEffect(() => { if (isElectron && isConfigured) { loadBalance(); loadProjects(); } }, [isConfigured]);
  if (!isConfigured) return (<div className="space-y-6"><div><h1 className="text-2xl font-bold text-white flex items-center gap-2"><BarChart3 className="w-6 h-6 text-cyan-400" /> Позиции</h1></div><div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-12 text-center"><Key className="w-12 h-12 text-gray-700 mx-auto mb-3" /><p className="text-gray-400 font-medium">Topvisor не настроен</p><p className="text-gray-600 text-sm mt-1 mb-4">Настройте API-ключ в разделе «API»</p><button onClick={() => setActiveTab('api')} className="bg-cyan-600 hover:bg-cyan-500 text-white px-4 py-2 rounded-lg text-sm">Перейти в настройки API</button></div></div>);
  if (!isElectron) return (<div className="space-y-6"><div><h1 className="text-2xl font-bold text-white flex items-center gap-2"><BarChart3 className="w-6 h-6 text-cyan-400" /> Позиции</h1></div><div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4 flex items-center gap-3"><AlertTriangle className="w-5 h-5 text-yellow-400 shrink-0" /><div><p className="text-yellow-200 text-sm font-medium">Требуется Desktop версия</p><p className="text-yellow-200/70 text-xs">Запустите START-ELECTRON.bat</p></div></div></div>);
  const getPositionByDate = (item: PositionData, date: string): number | null => { const pd = item.positionsData; if (!pd) return null; for (const key of Object.keys(pd)) { if (key.startsWith(date)) { const val = pd[key]; if (val == null) return null; const p = val.position ?? val; if (p === '--' || p === '-' || p === '' || p === null) return null; const n = parseInt(String(p), 10); return isNaN(n) ? null : n; } } return null; };
  const getPositionColor = (pos: number | null) => { if (pos === null) return 'text-gray-600'; if (pos <= 3) return 'text-emerald-400 font-bold'; if (pos <= 10) return 'text-green-400'; if (pos <= 30) return 'text-yellow-400'; if (pos <= 50) return 'text-orange-400'; return 'text-red-400'; };
  const getTrend = (c: number | null, p: number | null) => { if (c === null || p === null) return null; return p - c; };
  const formatDate = (d: string) => { try { const dt = new Date(d); return `${dt.getDate().toString().padStart(2,'0')}.${(dt.getMonth()+1).toString().padStart(2,'0')}`; } catch { return d; } };
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><div><h1 className="text-2xl font-bold text-white flex items-center gap-2"><BarChart3 className="w-6 h-6 text-cyan-400" /> Позиции</h1><p className="text-gray-400 text-sm mt-1">Topvisor — позиции по дням</p></div><div className="flex items-center gap-2">{balance !== null && <span className="text-emerald-400 text-sm font-medium">{balance.toFixed(2)} ₽</span>}<button onClick={loadBalance} disabled={loading} className="p-2 hover:bg-gray-700 rounded-lg"><RefreshCw className={`w-4 h-4 text-gray-400 ${loading ? 'animate-spin' : ''}`} /></button></div></div>
      {(balanceError || projectsError) && <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-red-400" /><span className="text-red-300 text-sm">{balanceError || projectsError}</span></div>}
      <div className="grid grid-cols-4 gap-3"><div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center"><p className="text-xs text-gray-500">Баланс</p><p className="text-lg font-bold text-white">{loading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : balance !== null ? `${balance.toFixed(2)} ₽` : '—'}</p></div><div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center"><p className="text-xs text-gray-500">Проектов</p><p className="text-lg font-bold text-cyan-400">{projects.length}</p></div><div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center"><p className="text-xs text-gray-500">Ключевых слов</p><p className="text-lg font-bold text-purple-400">{keywords.length}</p></div><div className="bg-gray-800/50 border border-gray-700/50 rounded-lg p-3 text-center"><p className="text-xs text-gray-500">Дат</p><p className="text-lg font-bold text-amber-400">{positionDates.length}</p></div></div>
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden"><div className="p-4 border-b border-gray-700/50 flex items-center justify-between"><h3 className="text-white font-semibold flex items-center gap-2"><Globe className="w-4 h-4 text-cyan-400" /> Проекты ({projects.length})</h3><button onClick={loadProjects} disabled={projectsLoading} className="p-1.5 hover:bg-gray-700 rounded"><RefreshCw className={`w-4 h-4 text-gray-400 ${projectsLoading ? 'animate-spin' : ''}`} /></button></div>
        {projectsLoading ? <div className="p-8 text-center"><Loader2 className="w-6 h-6 text-cyan-400 animate-spin mx-auto mb-2" /><p className="text-gray-500 text-sm">Загрузка...</p></div> : projects.length === 0 ? <div className="p-8 text-center"><Search className="w-10 h-10 text-gray-700 mx-auto mb-2" /><p className="text-gray-400 text-sm">Нет проектов</p></div> : (
          <div className="divide-y divide-gray-700/30">{projects.map(project => (<div key={project.id}>
            <div className="flex items-center justify-between p-4 hover:bg-gray-700/20 cursor-pointer" onClick={() => { setExpandedProject(expandedProject === project.id ? null : project.id); if (expandedProject !== project.id) loadPositions(project); }}>
              <div className="flex items-center gap-3">
                <Globe className="w-4 h-4 text-cyan-400" />
                <div>
                  <p className="text-white text-sm font-medium">{project.name}</p>
                  <p className="text-gray-500 text-xs">{project.site}</p>
                </div>
                {/* v3.9: Статус проверки */}
                {(project as any).status_positions === 2 && (
                  <div className="flex items-center gap-1.5 ml-2">
                    <Loader2 className="w-3 h-3 text-amber-400 animate-spin" />
                    <span className="text-xs text-amber-400 font-medium">Проверка: {(project as any).positions_percent || 0}%</span>
                  </div>
                )}
                {(project as any).status_positions === 0 && positionDates.length === 0 && selectedProject?.id === project.id && !positionsLoading && (
                  <span className="text-xs text-gray-500 ml-2">Нет данных</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button onClick={(e) => { e.stopPropagation(); loadPositions(project); }} className="px-3 py-1.5 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-400 rounded text-xs">Позиции</button>
                <button onClick={(e) => { e.stopPropagation(); startPositionCheck(project); }} disabled={checkingPositions || (project as any).status_positions === 2} className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 rounded text-xs flex items-center gap-1 disabled:opacity-50">
                  {(project as any).status_positions === 2 ? <Loader2 className="w-3 h-3 animate-spin" /> : checkingPositions ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                  {(project as any).status_positions === 2 ? `${(project as any).positions_percent || 0}%` : 'Проверить'}
                </button>
                <button onClick={(e) => { e.stopPropagation(); loadProjects(); }} className="p-1.5 hover:bg-gray-700 rounded text-gray-500 hover:text-gray-300" title="Обновить статус"><RefreshCw className="w-3 h-3" /></button>
                {expandedProject === project.id ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
              </div>
            </div>
            {expandedProject === project.id && selectedProject?.id === project.id && (<div className="px-4 pb-4">{positionsLoading ? <div className="py-6 text-center"><Loader2 className="w-5 h-5 text-cyan-400 animate-spin mx-auto mb-2" /><p className="text-gray-500 text-sm">Загрузка позиций...</p></div> : positions.length === 0 ? <div className="py-6 text-center"><Search className="w-8 h-8 text-gray-700 mx-auto mb-2" /><p className="text-gray-400 text-sm">{(project as any).status_positions === 2 ? `⏳ Проверка идёт (${(project as any).positions_percent || 0}%). Дождитесь завершения и нажмите "Позиции".` : 'Нет данных о позициях. Нажмите "Проверить" для запуска, затем дождитесь завершения.'}</p><p className="text-gray-600 text-xs mt-2">Статус: {(project as any).status_positions === 0 ? 'Готов' : (project as any).status_positions === 1 ? 'В очереди' : (project as any).status_positions === 2 ? 'Проверяется' : (project as any).status_positions === 3 ? 'Завершено' : 'Неизвестно'}</p></div> : (<div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="border-b border-gray-700/50"><th className="text-left py-2 px-2 text-gray-500 font-medium sticky left-0 bg-gray-800/50 min-w-[200px]">Ключевое слово</th>{positionDates.map(date => (<th key={date} className="text-center py-2 px-1.5 text-gray-500 font-medium whitespace-nowrap min-w-[50px]">{formatDate(date)}</th>))}<th className="text-center py-2 px-2 text-gray-500 font-medium min-w-[70px]">Δ тренд</th></tr></thead><tbody>{positions.slice(0, 100).map((pos, idx) => { const kwName = pos.name || pos.keyword || `#${pos.id || idx}`; const posValues = positionDates.map(d => getPositionByDate(pos, d)); const lastNonNull = [...posValues].reverse().find(v => v !== null); const prevIdx2 = posValues.lastIndexOf(lastNonNull as any); const prevNonNull = prevIdx2 > 0 ? posValues.slice(0, prevIdx2).reverse().find(v => v !== null) : null; const diff = getTrend(lastNonNull ?? null, prevNonNull ?? null); return (<tr key={idx} className="border-b border-gray-700/20 hover:bg-gray-700/10"><td className="py-1.5 px-2 text-white sticky left-0 bg-gray-900/80 truncate max-w-[200px]" title={kwName}>{kwName}</td>{posValues.map((val, di) => (<td key={di} className={`py-1.5 px-1.5 text-center ${getPositionColor(val)}`}>{val !== null ? val : <span className="text-gray-700">—</span>}</td>))}<td className="py-1.5 px-2 text-center">{diff !== null && diff > 0 && <span className="text-emerald-400 flex items-center justify-center gap-0.5"><TrendingUp className="w-3 h-3" />+{diff}</span>}{diff !== null && diff < 0 && <span className="text-red-400 flex items-center justify-center gap-0.5"><TrendingDown className="w-3 h-3" />{diff}</span>}{diff !== null && diff === 0 && <span className="text-gray-500 flex items-center justify-center gap-0.5"><Minus className="w-3 h-3" />0</span>}{diff === null && <span className="text-gray-700">—</span>}</td></tr>); })}</tbody></table>{positions.length > 100 && <p className="text-gray-600 text-xs text-center mt-2">Показано 100 из {positions.length}</p>}</div>)}</div>)}
          </div>))}</div>)}
      </div>
      <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl p-4 flex gap-3"><Info className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" /><div><h4 className="text-white text-sm font-medium">Как пользоваться</h4><p className="text-gray-400 text-xs mt-1">1. Нажмите <strong className="text-emerald-400">"Проверить"</strong> — Topvisor начнёт сканирование позиций (1-5 мин, ~1.5₽/100 слов).<br/>2. Дождитесь завершения (прогресс 100%, статус "Готов"). Нажмите 🔄 для обновления статуса.<br/>3. Нажмите <strong className="text-cyan-400">"Позиции"</strong> — загрузит результаты проверки по дням.</p></div></div>
    </div>);
};
