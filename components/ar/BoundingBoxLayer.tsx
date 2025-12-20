

import React from 'react';
import { useTactical } from '../../contexts/TacticalContext';
import { useHardware } from '../../contexts/HardwareContext';
import { CLASS_TRANSLATIONS } from '../../constants';

const CLASS_COLORS: Record<string, string> = {
  'person': '#00ff41',
  'gun': '#ff0033',
  'knife': '#ff0033',
  'scissors': '#ff0033',
  'cell phone': '#00ffff',
  'laptop': '#00ffff',
  'tv': '#00ffff',
  'backpack': '#ffaa00',
  'suitcase': '#ffaa00',
  'car': '#ffff00',
  'truck': '#ffff00',
  'motorcycle': '#ffff00',
  'bottle': '#ffffff',
  'cup': '#ffffff',
  'chair': '#888888',
  'couch': '#888888',
};

const DEFAULT_COLOR = '#00ff41';

const Wireframe3DModel: React.FC<{ 
    width: number; 
    height: number; 
    depth: number; 
    color: string; 
    label: string;
    distance: number;
    score: number;
    isThreat: boolean;
    source: string;
    unitId?: string;
    isFocused: boolean;
    segmentationProgress: number;
    isSynced: boolean;
}> = ({ width, height, depth, color, label, distance, score, isThreat, source, unitId, isFocused, segmentationProgress, isSynced }) => {
    
    const isNetwork = source === 'NETWORK';
    const finalColor = isNetwork ? '#00ffff' : color;
    const displayLabel = isNetwork ? `[${unitId}] ${label}` : label;

    return (
        <div 
            className="absolute flex items-center justify-center pointer-events-none"
            style={{ 
                width: `${width}px`, 
                height: `${height}px`,
                perspective: '1200px',
                transformStyle: 'preserve-3d'
            }}
        >
            {/* Main 3D Box */}
            <div 
                className={`relative w-full h-full transition-all duration-300 ${isThreat ? 'animate-pulse' : ''} ${isNetwork ? 'animate-[net_pulse_4s_ease-in-out_infinite] opacity-60' : ''}`}
                style={{ 
                    transformStyle: 'preserve-3d',
                    transform: `translateZ(${depth/2}px)`
                }}
            >
                {/* Front Panel */}
                <div className={`absolute inset-0 border-[1.5px] overflow-hidden transition-all duration-500 ${isNetwork ? 'border-dashed' : 'border-solid'}`} 
                     style={{ 
                         borderColor: `${finalColor}${isNetwork ? '44' : 'aa'}`, 
                         background: isFocused ? `${finalColor}11` : `linear-gradient(to bottom, transparent, ${finalColor}08, transparent)`,
                         boxShadow: isThreat ? `inset 0 0 30px ${finalColor}33` : isNetwork ? `inset 0 0 10px ${finalColor}11` : 'none',
                         borderRadius: isFocused ? '0' : '2px'
                     }}>
                    
                    {/* Synced status indicator */}
                    {isSynced && (
                        <div className="absolute top-1 right-1 px-1 bg-ghost-green text-black text-[6px] font-black animate-pulse">
                            MESH_SYNC
                        </div>
                    )}

                    {/* Scanline */}
                    <div className="w-full h-[2px] bg-current absolute animate-[tactical_scan_3s_linear_infinite]" 
                         style={{ backgroundColor: finalColor, boxShadow: `0 0 15px ${finalColor}` }} />
                </div>
                
                {/* Back Panel */}
                <div className={`absolute inset-0 border-[1px] ${isNetwork ? 'border-dashed' : 'border-solid'}`} 
                     style={{ 
                         borderColor: `${finalColor}22`, 
                         transform: `translateZ(-${depth}px)`,
                         opacity: 0.3
                     }} />

                {/* Brackets */}
                <div className="absolute -top-2 -left-2 w-5 h-5 border-t-2 border-l-2" style={{ borderColor: finalColor, opacity: isNetwork ? 0.5 : 1 }} />
                <div className="absolute -top-2 -right-2 w-5 h-5 border-t-2 border-r-2" style={{ borderColor: finalColor, opacity: isNetwork ? 0.5 : 1 }} />
            </div>

            {/* Tactical UI Panel */}
            <div 
                className={`absolute left-full ml-5 flex flex-col font-mono bg-black/90 backdrop-blur-xl p-3 border-l-4 shadow-[0_0_40px_rgba(0,0,0,0.8)] min-w-[150px] transition-all duration-300`}
                style={{ 
                    color: finalColor, 
                    borderLeftColor: finalColor, 
                    transform: `translateZ(60px) rotateY(-20deg) scale(${isFocused ? 1.1 : 1})`,
                    boxShadow: isFocused ? `0 0 30px ${finalColor}33` : isNetwork ? `0 0 15px ${finalColor}22` : 'none',
                    opacity: isNetwork && !isFocused ? 0.5 : 1
                }}
            >
                <div className="flex flex-col border-b border-white/20 pb-1.5 mb-2">
                    <div className="flex justify-between items-center gap-2">
                        <span className={`text-[13px] font-hud font-bold tracking-[0.2em] uppercase truncate`}>{displayLabel}</span>
                        <span className={`text-[7px] px-1 font-black ${isNetwork ? 'bg-ghost-cyan text-black' : 'bg-white/10'}`}>{source}</span>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-[10px] mb-2 font-bold">
                    <div className="flex flex-col">
                        <span className="opacity-40 text-[7px] uppercase tracking-tighter">DIST</span>
                        <span className="text-white">{distance.toFixed(1)}m</span>
                    </div>
                    <div className="flex flex-col text-right">
                        <span className="opacity-40 text-[7px] uppercase tracking-tighter">SOURCE</span>
                        <span>{isSynced ? 'MESH' : source}</span>
                    </div>
                </div>

                <div className={`text-[8px] font-black py-0.5 px-2 mt-2 text-center border transition-colors ${isThreat ? 'bg-red-900/40 border-red-500 animate-pulse' : isSynced ? 'bg-green-900/20 border-green-500 text-ghost-green' : 'bg-white/5 border-white/10'}`}>
                    {isThreat ? 'HOSTILE' : isSynced ? 'MULTI-LINK ACTIVE' : isNetwork ? 'REMOTE DATA' : 'LOCAL LINK'}
                </div>
            </div>
            
            <style dangerouslySetInnerHTML={{ __html: `
                @keyframes tactical_scan {
                    0% { top: -2%; opacity: 0; }
                    15% { opacity: 1; }
                    85% { opacity: 1; }
                    100% { top: 102%; opacity: 0; }
                }
                @keyframes net_pulse {
                    0%, 100% { opacity: 0.4; transform: translateZ(${depth/2}px) scale(1); }
                    50% { opacity: 0.8; transform: translateZ(${depth/2}px) scale(1.02); }
                }
            `}} />
        </div>
    );
};

export const BoundingBoxLayer: React.FC = () => {
  const { detections } = useTactical();
  const { videoRef } = useHardware();

  if (!videoRef.current) return null;

  const { videoWidth, videoHeight } = videoRef.current;
  const viewWidth = window.innerWidth;
  const viewHeight = window.innerHeight;

  const scaleX = viewWidth / videoWidth;
  const scaleY = viewHeight / videoHeight;

  return (
    <div className="absolute inset-0 z-30 pointer-events-none overflow-hidden" style={{ perspective: '1200px' }}>
      {detections.filter(det => det.bbox).map((det) => {
        // We've already filtered, so det.bbox is guaranteed to exist.
        const [x, y, w, h] = det.bbox!; 
        const color = CLASS_COLORS[det.class] || DEFAULT_COLOR;
        const label = CLASS_TRANSLATIONS[det.class] || det.class.toUpperCase();
        
        const scaledX = x * scaleX;
        const scaledY = y * scaleY;
        const scaledW = w * scaleX;
        const scaledH = h * scaleY;
        
        const depth = scaledW * 0.7;

        return (
          <div
            key={det.id}
            className="absolute transition-all duration-300 ease-out"
            style={{
              left: `${scaledX}px`,
              top: `${scaledY}px`,
            }}
          >
            <Wireframe3DModel 
                width={scaledW} 
                height={scaledH} 
                depth={depth} 
                color={color} 
                label={label}
                distance={det.distance}
                score={det.score}
                isThreat={det.type === 'THREAT'}
                source={det.source}
                unitId={det.unitId}
                isFocused={!!det.isFocused}
                segmentationProgress={det.segmentationProgress || 0}
                isSynced={!!det.isSynced}
            />
          </div>
        );
      })}
    </div>
  );
};
