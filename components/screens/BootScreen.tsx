
import React, { useState, useEffect, useCallback } from 'react';
import { useHardware } from '../../contexts/HardwareContext';

const BOOT_LOGS = [
  "ИНИЦИАЛИЗАЦИЯ ЯДРА GHOST...",
  "ПОДКЛЮЧЕНИЕ НЕЙРО-ИНТЕРФЕЙСА...",
  "СИНХРОНИЗАЦИЯ СЕНСОРОВ VR...",
  "ЗАГРУЗКА ТАКТИЧЕСКИХ МОДУЛЕЙ...",
  "ПРОВЕРКА ШИФРОВАНИЯ КАНАЛА...",
  "ПОИСК ДОСТУПНЫХ УСТРОЙСТВ ВИДЕО...",
  "СИСТЕМА ГОТОВА К ПОГРУЖЕНИЮ"
];

export const BootScreen: React.FC = () => {
  const { initializeSystem, videoRef } = useHardware();
  const [logs, setLogs] = useState<string[]>([]);
  const [showButton, setShowButton] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let delay = 0;
    BOOT_LOGS.forEach((log, index) => {
      delay += Math.random() * 300 + 100;
      setTimeout(() => {
        setLogs(prev => [...prev, log]);
        if (index === BOOT_LOGS.length - 1) setShowButton(true);
      }, delay);
    });
  }, []);

  const handleStart = useCallback(async () => {
    setIsLoading(true);
    
    // Попытка войти в полноэкранный режим для лучшего VR-опыта
    try {
        const el = document.documentElement;
        if (el.requestFullscreen) {
            await el.requestFullscreen();
        }
    } catch (e) {
        console.warn("Fullscreen permission denied");
    }

    // Инициализация оборудования
    await initializeSystem();
    
    // Принудительный запуск видео
    if (videoRef.current && videoRef.current.paused) {
        try { await videoRef.current.play(); } catch(e) {}
    }
  }, [initializeSystem, videoRef]);

  return (
    <div className="fixed inset-0 bg-black z-[100] flex flex-col items-center justify-center font-mono text-ghost-green p-6 overflow-hidden">
      <div className="absolute inset-0 z-0 opacity-20 pointer-events-none">
        <div className="w-full h-full bg-[radial-gradient(circle_at_center,rgba(0,255,65,0.2)_0%,transparent_70%)] animate-pulse"></div>
      </div>

      <div className="w-full max-w-lg border border-ghost-green/40 p-8 bg-black/80 backdrop-blur-xl relative z-10 shadow-[0_0_50px_rgba(0,255,65,0.1)]">
        {/* Декоративные углы */}
        <div className="absolute -top-1 -left-1 w-6 h-6 border-t-2 border-l-2 border-ghost-green"></div>
        <div className="absolute -top-1 -right-1 w-6 h-6 border-t-2 border-r-2 border-ghost-green"></div>
        <div className="absolute -bottom-1 -left-1 w-6 h-6 border-b-2 border-l-2 border-ghost-green"></div>
        <div className="absolute -bottom-1 -right-1 w-6 h-6 border-b-2 border-r-2 border-ghost-green"></div>

        <div className="text-center mb-8">
            <h1 className="text-5xl font-hud font-bold mb-2 animate-pulse tracking-[0.3em] text-ghost-green drop-shadow-[0_0_20px_rgba(0,255,65,0.6)]">
            GHOST OS
            </h1>
            <p className="text-[10px] text-ghost-cyan tracking-widest uppercase opacity-60 italic">Advanced Combat Interface // v1.0.4-VR</p>
        </div>
        
        <div className="space-y-2 mb-10 h-56 overflow-y-auto font-mono border-t border-b border-ghost-green/20 py-6 no-scrollbar">
          {logs.map((log, i) => (
            <div key={i} className="flex items-start animate-in fade-in slide-in-from-left duration-500">
              <span className="text-ghost-cyan mr-3 shrink-0 font-bold">{`>>`}</span>
              <span className="text-[11px] leading-relaxed uppercase tracking-wider">{log}</span>
            </div>
          ))}
          <div className="animate-pulse text-ghost-cyan h-4 w-2 bg-ghost-cyan mt-1 ml-1"></div>
        </div>
        
        {showButton && (
          <>
            <p className="text-center text-ghost-cyan/70 text-[10px] tracking-widest mb-4 animate-pulse">
              ТРЕБУЕТСЯ ДОСТУП К КАМЕРЕ И МИКРОФОНУ
            </p>
            <button
              onClick={handleStart}
              disabled={isLoading}
              className={`w-full py-5 border-2 border-ghost-green transition-all uppercase tracking-[0.4em] font-black relative group overflow-hidden ${isLoading ? 'bg-ghost-green text-black animate-pulse' : 'bg-ghost-green/5 hover:bg-ghost-green hover:text-black shadow-[0_0_20px_rgba(0,255,65,0.2)]'}`}
            >
              <span className="relative z-10 text-lg">{isLoading ? "АКТИВАЦИЯ..." : "ПОДКЛЮЧИТЬСЯ"}</span>
              <div className="absolute inset-0 bg-white/10 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700 skew-x-12"></div>
            </button>
          </>
        )}
      </div>

      <div className="mt-12 text-[9px] text-ghost-green/30 text-center uppercase tracking-[0.5em] animate-pulse">
        System ID: PX-992 // Neural Link 0x88F // VR Optimized
      </div>
    </div>
  );
};
