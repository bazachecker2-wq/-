
import React, { useMemo } from 'react';
import { HardwareProvider, useHardware } from './contexts/HardwareContext';
import { TacticalProvider } from './contexts/TacticalContext';
import { GhostProvider } from './contexts/GhostContext';
import { BootScreen } from './components/screens/BootScreen';
import { BoundingBoxLayer } from './components/ar/BoundingBoxLayer';
import { StatusOverlay } from './components/hud/StatusOverlay';
import { SystemStatus } from './types';

const MainInterface: React.FC = () => {
  const { status, videoRef, error, isStereoMode, visionMode } = useHardware();

  const videoFilter = useMemo(() => {
    switch (visionMode) {
      case 'NVG':
        return 'sepia(1) hue-rotate(70deg) brightness(1.5) contrast(1.5) saturate(0.5)';
      case 'EMF':
        return 'invert(1) hue-rotate(180deg) saturate(2.5) contrast(1.2) brightness(0.8)';
      default:
        return 'contrast(1.2) brightness(1.1) saturate(1.2)';
    }
  }, [visionMode]);

  const HUDContent = (
    <div className="relative w-full h-full overflow-hidden">
        {visionMode === 'NVG' && (
          <div className="absolute inset-0 z-40 pointer-events-none bg-ghost-green/10 opacity-20 mix-blend-overlay"></div>
        )}
        {visionMode === 'EMF' && (
          <div className="absolute inset-0 z-40 pointer-events-none overflow-hidden">
            <div className="w-full h-full animate-[glitch_2s_infinite] opacity-10 bg-[radial-gradient(circle,transparent_20%,#00ffff_100%)]"></div>
          </div>
        )}
        <BoundingBoxLayer />
        <StatusOverlay />
    </div>
  );

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden font-mono">
      
      {/* Video Layer - Pass-through */}
      <video
        ref={videoRef}
        className="absolute inset-0 w-full h-full object-cover" 
        style={{ filter: videoFilter }}
        playsInline muted autoPlay
      />
      
      {/* HUD Effects */}
      <div className="absolute inset-0 z-40 pointer-events-none scanlines opacity-30"></div>
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_center,transparent_40%,rgba(0,0,0,0.6)_100%)] z-20" />

      {/* Boot Screen */}
      {status === SystemStatus.BOOTING && <BootScreen />}

      {/* Error Overlay */}
      {status === SystemStatus.ERROR && (
        <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black text-ghost-red p-6 text-center">
          <div className="border border-ghost-red p-8 bg-ghost-red/10 backdrop-blur-md max-w-lg w-full">
            <h1 className="text-3xl font-hud font-bold mb-4 animate-pulse uppercase">КРИТИЧЕСКИЙ СБОЙ</h1>
            <p className="mb-8 font-mono text-sm opacity-80">{error}</p>

            {error === "ДОСТУП К КАМЕРЕ ЗАПРЕЩЕН" && (
              <div className="text-left text-ghost-cyan text-xs font-mono mb-6 p-4 border border-ghost-cyan/30 bg-ghost-cyan/10">
                <p className="font-bold mb-2 uppercase">Рекомендации по устранению:</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Проверьте адресную строку браузера на наличие заблокированного значка камеры/микрофона.</li>
                  <li>Нажмите на него и выберите "Всегда разрешать доступ".</li>
                  <li>Если значка нет, зайдите в настройки сайта для этого приложения и вручную предоставьте разрешения.</li>
                  <li>После изменения настроек перезагрузите страницу.</li>
                </ol>
              </div>
            )}

            <button onClick={() => window.location.reload()} className="w-full border border-ghost-red px-6 py-4 hover:bg-ghost-red hover:text-black transition-all font-bold tracking-[0.3em] uppercase">ПЕРЕЗАГРУЗКА ЯДРА</button>
          </div>
        </div>
      )}
      
      {/* Active System Overlay */}
      {status === SystemStatus.ACTIVE && (
         <TacticalProvider>
            <GhostProvider>
               {isStereoMode ? (
                 <div className="relative z-30 w-full h-full flex">
                    <div className="w-1/2 h-full border-r border-white/10">{HUDContent}</div>
                    <div className="w-1/2 h-full">{HUDContent}</div>
                 </div>
               ) : (
                 <div className="relative z-30 w-full h-full">{HUDContent}</div>
               )}
            </GhostProvider>
         </TacticalProvider>
      )}

      <div className="absolute inset-0 pointer-events-none mix-blend-screen opacity-10 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')]"></div>
    </div>
  );
};

const App: React.FC = () => {
  return (
    <HardwareProvider>
      <MainInterface />
    </HardwareProvider>
  );
};

export default App;
