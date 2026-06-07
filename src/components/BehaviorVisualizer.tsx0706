import React, { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { Search, Globe, MousePointer2, ArrowDownUp, MousePointerClick, Keyboard, Eye, Flame, Monitor, Loader2, Link } from 'lucide-react';

const getElectronAPI = (): any => { if (typeof window !== 'undefined' && (window as any).electronAPI?.isElectron) return (window as any).electronAPI; return null; };

export const BehaviorVisualizer: React.FC = () => {
  const { workerStatus, currentAction } = useAppStore();
  const cursorRef = useRef<HTMLDivElement>(null);
  const animFrameRef = useRef(0);
  const mousePosRef = useRef({ x: 50, y: 50 });
  const pathRef = useRef<Array<{ x: number; y: number }>>([]);
  const pathIdxRef = useRef(0);
  const wasRunningRef = useRef(false);
  const [typingText, setTypingText] = useState('');
  const [clicks, setClicks] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const clickIdRef = useRef(0);
  const electronAPI = getElectronAPI();
  const isElectron = !!electronAPI?.isElectron;

  useEffect(() => { if (isElectron && electronAPI) { electronAPI.onAutomationScreenshot?.((data: string) => setScreenshot(data)); return () => { electronAPI.removeAutomationListeners?.(); }; } }, [isElectron, electronAPI]);

  const generatePath = (sx: number, sy: number, ex: number, ey: number) => {
    const pts: Array<{ x: number; y: number }> = [];
    const cx1 = sx + (ex - sx) * 0.25 + (Math.random() - 0.5) * 40; const cy1 = sy + (ey - sy) * 0.1 + (Math.random() - 0.5) * 40;
    const cx2 = sx + (ex - sx) * 0.75 + (Math.random() - 0.5) * 40; const cy2 = sy + (ey - sy) * 0.9 + (Math.random() - 0.5) * 40;
    const steps = 25 + Math.floor(Math.random() * 15);
    for (let i = 0; i <= steps; i++) { const t = i / steps; const mt = 1 - t; pts.push({ x: mt ** 3 * sx + 3 * mt ** 2 * t * cx1 + 3 * mt * t ** 2 * cx2 + t ** 3 * ex, y: mt ** 3 * sy + 3 * mt ** 2 * t * cy1 + 3 * mt * t ** 2 * cy2 + t ** 3 * ey }); }
    return pts;
  };
  const newMouseTarget = () => { const cur = mousePosRef.current; pathRef.current = generatePath(cur.x, cur.y, 8 + Math.random() * 84, 8 + Math.random() * 84); pathIdxRef.current = 0; };

  useEffect(() => {
    if (!workerStatus.isRunning) { if (wasRunningRef.current) { if (cursorRef.current) { cursorRef.current.style.left = '50%'; cursorRef.current.style.top = '50%'; } mousePosRef.current = { x: 50, y: 50 }; setTypingText(''); setScreenshot(null); setClicks([]); wasRunningRef.current = false; } return; }
    wasRunningRef.current = true; let lastMoveTime = 0; let lastClickTime = 0; let nextMoveDelay = 1000 + Math.random() * 2000; let nextClickDelay = 3000 + Math.random() * 5000; newMouseTarget();
    const loop = (time: number) => {
      if (pathRef.current.length > 0 && pathIdxRef.current < pathRef.current.length) { const pt = pathRef.current[pathIdxRef.current]; mousePosRef.current = pt; if (cursorRef.current) { cursorRef.current.style.left = `${pt.x}%`; cursorRef.current.style.top = `${pt.y}%`; } pathIdxRef.current++; }
      else { if (!lastMoveTime) lastMoveTime = time; if (time - lastMoveTime > nextMoveDelay) { newMouseTarget(); lastMoveTime = 0; nextMoveDelay = 800 + Math.random() * 2500; } }
      if (currentAction.type === 'click') { if (!lastClickTime) lastClickTime = time; if (time - lastClickTime > nextClickDelay) { const id = clickIdRef.current++; setClicks(prev => [...prev, { id, x: mousePosRef.current.x, y: mousePosRef.current.y }]); setTimeout(() => setClicks(prev => prev.filter(c => c.id !== id)), 700); lastClickTime = time; nextClickDelay = 2000 + Math.random() * 4000; } } else { lastClickTime = 0; }
      animFrameRef.current = requestAnimationFrame(loop);
    };
    animFrameRef.current = requestAnimationFrame(loop); return () => cancelAnimationFrame(animFrameRef.current);
  }, [workerStatus.isRunning]);

  useEffect(() => {
    if (!workerStatus.isRunning) { setTypingText(''); return; } if (currentAction.type !== 'typing' && currentAction.type !== 'searching') { setTypingText(''); return; }
    const text = currentAction.searchQuery || 'ввод запроса...'; let i = 0; setTypingText('');
    const interval = setInterval(() => { i++; setTypingText(text.slice(0, i)); if (i >= text.length) clearInterval(interval); }, 80 + Math.random() * 100);
    return () => clearInterval(interval);
  }, [workerStatus.isRunning, currentAction.type, currentAction.searchQuery]);

  const getActionIcon = () => { switch (currentAction.type) { case 'searching': return <Search className="w-3.5 h-3.5" />; case 'navigating': return <Globe className="w-3.5 h-3.5" />; case 'mouse': return <MousePointer2 className="w-3.5 h-3.5" />; case 'scroll': return <ArrowDownUp className="w-3.5 h-3.5" />; case 'click': return <MousePointerClick className="w-3.5 h-3.5" />; case 'typing': return <Keyboard className="w-3.5 h-3.5" />; case 'reading': return <Eye className="w-3.5 h-3.5" />; case 'warmup': return <Flame className="w-3.5 h-3.5" />; case 'direct': return <Link className="w-3.5 h-3.5" />; default: return <Monitor className="w-3.5 h-3.5" />; } };
  const getActionColor = () => { switch (currentAction.type) { case 'searching': return 'text-blue-400 bg-blue-500/10'; case 'navigating': return 'text-purple-400 bg-purple-500/10'; case 'mouse': return 'text-cyan-400 bg-cyan-500/10'; case 'scroll': return 'text-emerald-400 bg-emerald-500/10'; case 'click': return 'text-amber-400 bg-amber-500/10'; case 'typing': return 'text-pink-400 bg-pink-500/10'; case 'reading': return 'text-indigo-400 bg-indigo-500/10'; case 'warmup': return 'text-orange-400 bg-orange-500/10'; case 'direct': return 'text-pink-400 bg-pink-500/10'; default: return 'text-gray-400 bg-gray-500/10'; } };
  const isActive = workerStatus.isRunning && currentAction.type !== 'idle';
  const showScreenshot = workerStatus.isRunning && screenshot;
  const displayUrl = currentAction.url || null;

  return (
    <div className="bg-gray-800/50 border border-gray-700/50 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700/50">
        <div className="flex items-center gap-2"><Monitor className="w-4 h-4 text-gray-400" /><span className="text-sm text-white font-medium">Просмотр браузера</span>{isElectron ? <span className="text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full">🖥️ Desktop</span> : <span className="text-xs bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded-full">🌐 Симуляция</span>}</div>
        {isActive && (<div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs ${getActionColor()}`}>{getActionIcon()}<span className="max-w-xs truncate">{currentAction.description}</span></div>)}
      </div>
      <div className="relative bg-gray-900" style={{ height: '350px' }}>
        <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-800 border-b border-gray-700">
          <div className="flex gap-1.5"><div className="w-3 h-3 rounded-full bg-red-500/60" /><div className="w-3 h-3 rounded-full bg-yellow-500/60" /><div className="w-3 h-3 rounded-full bg-green-500/60" /></div>
          <div className="flex-1 bg-gray-900 rounded-md px-3 py-1 text-xs text-gray-400 font-mono truncate">
            {!workerStatus.isRunning ? <span>Ожидание запуска...</span> : currentAction.type === 'typing' ? (<><span>🔒 </span><span className="text-gray-500">{(displayUrl || 'https://yandex.ru').replace('https://', '')}</span><span className="text-gray-600">/search?text=</span><span className="text-white">{typingText}</span><span className="animate-pulse text-cyan-400">|</span></>) : currentAction.type === 'searching' && currentAction.searchQuery ? (<><span>🔒 </span><span className="text-gray-500">{(displayUrl || 'https://yandex.ru').replace('https://', '')}</span><span className="text-gray-600">/search?q=</span><span className="text-white">{currentAction.searchQuery}</span></>) : displayUrl ? (<><span>🔒 </span><span className="text-gray-300">{displayUrl.replace('https://', '')}</span></>) : <span>about:blank</span>}
          </div>
        </div>
        <div className="relative w-full" style={{ height: 'calc(100% - 32px)' }}>
          <div ref={cursorRef} className="absolute z-30 pointer-events-none transition-none" style={{ left: '50%', top: '50%' }}>{workerStatus.isRunning && <MousePointer2 className="w-5 h-5 text-white drop-shadow-lg" />}</div>
          {clicks.map(c => (<div key={c.id} className="absolute z-20 pointer-events-none" style={{ left: `${c.x}%`, top: `${c.y}%` }}><div className="w-6 h-6 border-2 border-amber-400 rounded-full animate-ping opacity-75" /></div>))}
          {!workerStatus.isRunning && (<div className="absolute inset-0 flex items-center justify-center"><div className="text-center"><Monitor className="w-12 h-12 text-gray-700 mx-auto mb-3" /><p className="text-gray-600 text-sm">Нажмите «Запустить» для начала</p><p className="text-gray-700 text-xs mt-1">Здесь будут отображаться действия браузера</p></div></div>)}
          {showScreenshot && (<img src={`data:image/png;base64,${screenshot}`} alt="Browser" className="w-full h-full object-contain" />)}
          {workerStatus.isRunning && !screenshot && (<div className="absolute inset-0 flex items-center justify-center"><div className="text-center max-w-md px-6">{currentAction.type === 'idle' ? (<><Loader2 className="w-8 h-8 text-cyan-400 animate-spin mx-auto mb-3" /><p className="text-gray-400 text-sm">{currentAction.description}</p></>) : (<><div className={`w-16 h-16 mx-auto mb-4 rounded-2xl flex items-center justify-center ${getActionColor()}`}><div className="scale-[2]">{getActionIcon()}</div></div><p className="text-white text-sm font-medium mb-1">{currentAction.description}</p>{displayUrl && <p className="text-gray-500 text-xs font-mono truncate">{displayUrl}</p>}{currentAction.searchQuery && (<div className="mt-3 bg-gray-800/80 rounded-lg px-4 py-2 inline-block"><span className="text-gray-500 text-xs">Запрос: </span><span className="text-cyan-400 text-xs font-medium">{currentAction.searchQuery}</span></div>)}{currentAction.progress > 0 && (<div className="mt-3 w-48 mx-auto bg-gray-800 rounded-full h-1.5"><div className="bg-cyan-500 h-1.5 rounded-full transition-all duration-500" style={{ width: `${currentAction.progress}%` }} /></div>)}{!isElectron && <p className="text-gray-600 text-xs mt-4">💡 В Desktop версии здесь будут скриншоты реального браузера</p>}</>)}</div></div>)}
        </div>
      </div>
    </div>
  );
};
