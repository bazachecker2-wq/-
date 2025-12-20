

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useTactical } from '../../contexts/TacticalContext';
import { useHardware } from '../../contexts/HardwareContext';
import { useGhost } from '../../contexts/GhostContext';
import { CLASS_TRANSLATIONS } from '../../constants';

const OffScreenIndicator: React.FC<{
  detection: any;
  position: 'left' | 'right';
}> = ({ detection, position }) => {
  const label = CLASS_TRANSLATIONS[detection.class] || detection.class.toUpperCase();
  const isRight = position === 'right';

  return (
    <div className={`flex items-center gap-2 animate-in fade-in slide-in-from-${position}-10 duration-500 ${isRight ? 'flex-row-reverse' : ''}`}>
      <div className={`font-hud text-lg ${detection.type === 'THREAT' ? 'text-ghost-red animate-pulse' : 'text-ghost-cyan'}`}>
        {isRight ? '<' : '>'}
      </div>
      <div className={`p-1.5 bg-black/60 backdrop-blur-md border-y-2 ${detection.type === 'THREAT' ? 'border-ghost-red/60' : 'border-ghost-cyan/40'} ${isRight ? 'text-right' : 'text-left'}`}>
        <div className="text-[8px] font-black text-white/70 tracking-widest">{`[${detection.unitId}]`}</div>
        <div className={`font-mono font-bold uppercase tracking-tighter ${detection.type === 'THREAT' ? 'text-ghost-red' : 'text-ghost-cyan'}`}>{label}</div>
        <div className="text-[9px] text-white/50">{detection.distance.toFixed(0)}m</div>
      </div>
    </div>
  );
};

export const StatusOverlay: React.FC = () => {
  const { fps, isBroadcasting, isReceiving, externalDevices, detections } = useTactical();
  const { videoRef, isStereoMode, toggleStereoMode } = useHardware();
  const { isConnected, isSpeaking, isAnalyzing, inputLevel, logs, resumeAudioContexts, connect, liveOperatorTranscript } = useGhost();
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleInteraction = useCallback(async () => {
    await resumeAudioContexts();
    if (videoRef.current?.paused) try { await videoRef.current.play(); } catch (e) {}
    if (!isConnected) connect();
  }, [resumeAudioContexts, videoRef, isConnected, connect]);

  const offScreenTargets = useMemo(() => {
      const left = detections.filter(d => d.offScreenDirection === 'left');
      const right = detections.filter(d => d.offScreenDirection === 'right');
      return { left, right };
  }, [detections]);

  const isOverloaded = inputLevel > 0.4;
  const isListening = inputLevel > 0.05 && !isSpeaking;

  return (
    <div className={`absolute inset-0 pointer-events-none flex flex-col justify-between z-10 select-none ${isStereoMode ? 'p-12' : 'p-8'}`}>
      {/* Off-screen target indicators */}
      <div className="absolute top-1/3 left-0 right-0 h-1/3 flex justify-between items-center px-4">
          <div className="flex flex-col gap-4">
              {offScreenTargets.left.map(d => <OffScreenIndicator key={d.id} detection={d} position="left" />)}
          </div>
          <div className="flex flex-col gap-4">
              {offScreenTargets.right.map(d => <OffScreenIndicator key={d.id} detection={d} position="right" />)}
          </div>
      </div>

      {/* Top Bar */}
      <div className="flex justify-between items-start">
        <div className="flex flex-col bg-black/40 p-3 backdrop-blur-md border-l-4 border-ghost-green/60">
          <h2 className="font-hud text-2xl text-ghost-green tracking-[0.3em] mb-1 drop-shadow-[0_0_8px_rgba(0,255,65,0.4)]">
            GHOST-OS // VR-LINK
          </h2>
          <div className="font-mono text-[10px] text-ghost-green/80 space-y-1">
            <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-ghost-green animate-pulse' : 'bg-ghost-red'}`}></span>
                СВЯЗЬ: {isConnected ? (isAnalyzing ? "АНАЛИЗ..." : isSpeaking ? "ПЕРЕДАЧА" : isListening ? "ПРИЕМ" : "АКТИВНО") : "ПОИСК СИГНАЛА..."}
                {isAnalyzing && <span className="ml-2 text-ghost-cyan animate-pulse tracking-tighter">[LIVE_FEED]</span>}
            </div>
            <div className="text-white/40 font-bold uppercase tracking-widest text-[8px]">
              MESH: {isBroadcasting ? 'TX' : isReceiving ? 'RX' : 'STBY'} // FPS: {fps}
            </div>
          </div>
        </div>

        {/* Mesh Status Panel */}
        <div className="flex gap-4">
             <div className="flex flex-col items-end bg-black/40 p-2 border-r-2 border-ghost-cyan/40">
                <div className="text-[8px] font-black text-ghost-cyan tracking-widest uppercase mb-1">Tactical Mesh</div>
                <div className="flex gap-2">
                    {externalDevices.map(dev => (
                        <div key={dev.id} className="flex flex-col items-end opacity-70">
                            <span className="text-[7px] text-white">{dev.name}</span>
                            <div className="w-12 h-1 bg-white/10 overflow-hidden">
                                <div className="h-full bg-ghost-cyan" style={{ width: `${dev.signal}%` }}></div>
                            </div>
                        </div>
                    ))}
                </div>
             </div>
             <div className="flex flex-col items-end gap-3 pointer-events-auto">
                <div className="text-3xl font-hud font-bold text-ghost-green drop-shadow-[0_0_10px_rgba(0,255,65,0.4)]">
                    {time.toLocaleTimeString('ru-RU', { hour12: false })}
                </div>
                <button 
                    onClick={(e) => { e.stopPropagation(); toggleStereoMode(); }}
                    className={`px-4 py-2 border-2 text-[10px] font-black transition-all uppercase tracking-widest backdrop-blur-md ${isStereoMode ? 'bg-ghost-green text-black border-ghost-green' : 'bg-black/40 border-ghost-green/40 text-ghost-green hover:bg-ghost-green/20'}`}
                >
                    {isStereoMode ? 'STEREO: ON' : 'STEREO: OFF'}
                </button>
             </div>
        </div>
      </div>

      {/* Bottom Comms & Logs */}
      <div className="flex justify-between items-end gap-10">
         <div className="flex-1 max-w-xl mb-4">
             {/* Live Operator Transcript */}
             <div className="h-10 mb-2 flex items-end">
                {liveOperatorTranscript && (
                    <div className="w-full p-2 bg-black/60 border-b-2 border-ghost-cyan/50 backdrop-blur-sm animate-in fade-in slide-in-from-bottom-2 duration-300 flex items-center">
                        <span className="text-ghost-cyan mr-3 font-bold text-xs">{`>>`}</span>
                        <span className="font-mono uppercase font-bold tracking-tight text-ghost-cyan text-sm flex-1">{liveOperatorTranscript}</span>
                        <span className="inline-block w-2 h-4 bg-ghost-cyan ml-2 animate-pulse"></span>
                    </div>
                )}
            </div>
            
             <div className="mb-4 flex flex-col justify-end min-h-[140px] overflow-hidden space-y-2">
                {logs.map((log) => (
                    <div key={log.id} className={`text-[10px] font-mono px-3 py-1.5 border-l-4 backdrop-blur-md transition-all duration-300 ${
                        log.source === 'GHOST' ? 'bg-ghost-green/10 border-ghost-green text-ghost-green' : 
                        log.source === 'OPERATOR' ? 'bg-ghost-cyan/5 border-ghost-cyan/60 text-ghost-cyan' : 
                        'bg-white/5 border-white/60 text-white/90'
                    }`}>
                        <div className="flex justify-between items-center mb-0.5">
                            <span className="text-[7px] font-black uppercase tracking-widest opacity-60">{log.source}</span>
                            <span className="text-[6px] opacity-40">{new Date(log.timestamp).toLocaleTimeString()}</span>
                        </div>
                        <span className="leading-relaxed uppercase font-bold tracking-tight">{log.text}</span>
                    </div>
                ))}
             </div>

             <div className={`h-16 border-l-4 border-b-2 relative bg-black/60 backdrop-blur-xl overflow-hidden transition-colors duration-300 ${
                 isOverloaded ? 'border-ghost-red/60' : isBroadcasting ? 'border-ghost-green' : isReceiving ? 'border-ghost-cyan' : 'border-ghost-green/40'
             }`}>
                {/* Индикация передачи данных в сеть */}
                {isBroadcasting && <div className="absolute top-0 right-0 p-1 text-[6px] bg-ghost-green text-black font-black animate-pulse">TX_MESH</div>}
                {isReceiving && <div className="absolute top-0 right-0 p-1 text-[6px] bg-ghost-cyan text-black font-black animate-pulse">RX_LINK</div>}

                <div className="absolute bottom-0 left-0 right-0 h-full flex items-end gap-[1px] px-2 pb-1">
                    {[...Array(60)].map((_, i) => {
                        const isActive = isSpeaking || inputLevel > 0.01;
                        let height = 3;
                        if (isActive) {
                            height = isSpeaking ? (20 + Math.random() * 70) : (inputLevel * 500 * (0.5 + Math.random()));
                        }
                        return (
                            <div key={i} 
                                 className={`flex-1 transition-all duration-75 ${
                                     isOverloaded ? 'bg-ghost-red' : 
                                     isSpeaking ? 'bg-ghost-green shadow-[0_0_5px_#00ff41]' : 
                                     inputLevel > 0.01 ? 'bg-ghost-cyan shadow-[0_0_5px_#00ffff]' : 
                                     'bg-white/5'
                                 }`} 
                                 style={{ height: `${Math.min(100, height)}%` }} 
                            />
                        );
                    })}
                </div>
             </div>
         </div>
         
         <div className="text-right pb-4">
            <div className="text-[12px] text-ghost-cyan font-black mb-1 tracking-[0.3em] uppercase">GHOST VISUAL AI</div>
            <div className="text-[8px] text-white/40 uppercase tracking-[0.4em] font-mono">VISUAL FEED: ACTIVE // AUDIO: ONLINE</div>
         </div>
      </div>
      
      <div 
        className="fixed inset-0 pointer-events-auto z-[-1]" 
        onClick={handleInteraction}
      />
    </div>
  );
};
