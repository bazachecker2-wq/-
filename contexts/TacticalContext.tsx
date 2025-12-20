

import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { TacticalContextType, Detection, SystemStatus, ExternalDevice } from '../types';
import { useHardware } from './HardwareContext';
import { loadModel, detectObjects } from '../services/visionService';
import { SMOOTHING_FACTOR, CONFIDENCE_THRESHOLD, THREAT_CLASSES, DETECTION_INTERVAL_MS, CLASS_TRANSLATIONS } from '../constants';

const TacticalContext = createContext<TacticalContextType | undefined>(undefined);

const lerp = (start: number, end: number, factor: number, dt: number) => {
    const alpha = 1 - Math.pow(1 - factor, dt * 60);
    return start + (end - start) * alpha;
};

const estimateDistance = (bbox: [number, number, number, number], frameHeight: number): number => {
    const height = bbox[3];
    const percentage = height / (frameHeight || 480);
    if (percentage <= 0) return 99.9;
    return Math.min(99.9, 1.5 / percentage); 
};

const checkFocus = (bbox: [number, number, number, number], vw: number, vh: number): boolean => {
    const cx = bbox[0] + bbox[2] / 2;
    const cy = bbox[1] + bbox[3] / 2;
    const centerDistX = Math.abs(cx - vw / 2);
    const centerDistY = Math.abs(cy - vh / 2);
    return centerDistX < vw * 0.15 && centerDistY < vh * 0.15;
};

// Simulated off-screen targets
const SIMULATED_NETWORK_TARGETS = [
    { id: 'net-car-1', class: 'car', unitId: 'RAVEN-1', distance: 85.2, offScreenDirection: 'left' as const },
    { id: 'net-person-1', class: 'person', unitId: 'SPECTER', distance: 15.6, offScreenDirection: 'right' as const, type: 'THREAT' as const },
];

export const TacticalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { videoRef, status } = useHardware();
  const [detections, setDetections] = useState<Detection[]>([]);
  const [isVisionActive, setIsVisionActive] = useState(true);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [isReceiving, setIsReceiving] = useState(false);
  const [fps, setFps] = useState(0);
  
  const [externalDevices] = useState<ExternalDevice[]>([
      { id: 'SPECTER', name: 'SPECTER', type: 'UNIT', battery: 92, signal: 88, status: 'ONLINE' },
      { id: 'RAVEN-1', name: 'RAVEN-1', type: 'DRONE', battery: 45, signal: 65, status: 'ENGAGED' }
  ]);
  
  const renderRafRef = useRef<number | null>(null);
  const analysisTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  const targetDetectionsRef = useRef<Detection[]>([]);
  const displayDetectionsRef = useRef<Detection[]>([]);
  
  const lastFrameTimeRef = useRef<number>(performance.now());
  const frameCountRef = useRef<number>(0);
  const lastFpsUpdateRef = useRef<number>(performance.now());

  const runAnalysis = async () => {
    if (status !== SystemStatus.ACTIVE || !isVisionActive || !videoRef.current) {
        analysisTimeoutRef.current = setTimeout(runAnalysis, 500);
        return;
    }

    if (videoRef.current.readyState === 4 && !videoRef.current.paused) {
        try {
            const vw = videoRef.current.videoWidth;
            const vh = videoRef.current.videoHeight;
            
            const raw = await detectObjects(videoRef.current, CONFIDENCE_THRESHOLD);
            
            const local = raw.map(det => ({
                ...det,
                type: THREAT_CLASSES.includes(det.class) ? 'THREAT' : 'NEUTRAL',
                distance: estimateDistance(det.bbox, vh),
                source: 'LOCAL' as const,
                timestamp: Date.now(),
                isFocused: checkFocus(det.bbox, vw, vh)
            }));
            
            const currentNetwork = targetDetectionsRef.current.filter(d => d.source === 'NETWORK');
            targetDetectionsRef.current = [...local, ...currentNetwork];

        } catch (e) {
            console.warn("[GHOST] Analysis Skip");
        }
    }

    analysisTimeoutRef.current = setTimeout(runAnalysis, DETECTION_INTERVAL_MS);
  };

  const runRender = (time: number) => {
    const dt = (time - lastFrameTimeRef.current) / 1000;
    lastFrameTimeRef.current = time;

    frameCountRef.current++;
    if (time - lastFpsUpdateRef.current >= 1000) {
        setFps(frameCountRef.current);
        frameCountRef.current = 0;
        lastFpsUpdateRef.current = time;
    }

    const currentTargets = targetDetectionsRef.current;
    const newDisplayList: Detection[] = [];

    currentTargets.forEach(target => {
        const existing = displayDetectionsRef.current.find(d => d.id === target.id);
        
        const isSynced = target.bbox && currentTargets.some(other => 
            other.id !== target.id &&
            other.bbox &&
            Math.abs(other.bbox[0] - target.bbox[0]) < 60 &&
            other.source !== target.source
        );

        if (existing) {
            newDisplayList.push({
                ...target,
                isSynced,
                segmentationProgress: existing.segmentationProgress || 0,
                bbox: target.bbox && existing.bbox ? [
                    lerp(existing.bbox[0], target.bbox[0], SMOOTHING_FACTOR, dt),
                    lerp(existing.bbox[1], target.bbox[1], SMOOTHING_FACTOR, dt),
                    lerp(existing.bbox[2], target.bbox[2], SMOOTHING_FACTOR, dt),
                    lerp(existing.bbox[3], target.bbox[3], SMOOTHING_FACTOR, dt)
                ] : target.bbox,
            });
        } else {
            newDisplayList.push({ ...target, segmentationProgress: 0, isSynced });
        }
    });

    newDisplayList.forEach(d => {
        if (d.isFocused) {
            d.segmentationProgress = Math.min(100, (d.segmentationProgress || 0) + (dt * 50));
        } else {
            d.segmentationProgress = Math.max(0, (d.segmentationProgress || 0) - (dt * 100));
        }
    });

    displayDetectionsRef.current = newDisplayList;
    setDetections(newDisplayList);

    renderRafRef.current = requestAnimationFrame(runRender);
  };

  useEffect(() => {
    if (status === SystemStatus.ACTIVE && isVisionActive) {
      loadModel().then(() => {
          renderRafRef.current = requestAnimationFrame(runRender);
          runAnalysis();
      });
    }

    return () => {
      if (renderRafRef.current) cancelAnimationFrame(renderRafRef.current);
      if (analysisTimeoutRef.current) clearTimeout(analysisTimeoutRef.current);
    };
  }, [status, isVisionActive]);

  // Network Simulation (TX/RX)
  useEffect(() => {
    if (status !== SystemStatus.ACTIVE) return;

    // Simulate sending local data every 2s
    const broadcastInterval = setInterval(() => {
        const local = targetDetectionsRef.current.filter(d => d.source === 'LOCAL');
        if (local.length > 0) {
            setIsBroadcasting(true);
            setTimeout(() => setIsBroadcasting(false), 200);
        }
    }, 2000);

    // Simulate receiving network data every 2s
    const receiveInterval = setInterval(() => {
        setIsReceiving(true);
        setTimeout(() => setIsReceiving(false), 300);

        // Add or update off-screen targets
        const currentNetwork = targetDetectionsRef.current.filter(d => d.source === 'NETWORK');
        const updatedNetwork: Detection[] = [];

        SIMULATED_NETWORK_TARGETS.forEach(simTarget => {
            if (Math.random() > 0.3) { // 70% chance to be active
                const existing = currentNetwork.find(d => d.id === simTarget.id);
                updatedNetwork.push({
                    id: simTarget.id,
                    class: simTarget.class,
                    score: 0.95, // Network targets are confirmed
                    source: 'NETWORK',
                    type: simTarget.type || 'NEUTRAL',
                    timestamp: Date.now(),
                    distance: existing ? simTarget.distance + (Math.random() - 0.5) * 2 : simTarget.distance,
                    unitId: simTarget.unitId,
                    offScreenDirection: simTarget.offScreenDirection
                });
            }
        });
        
        const localDetections = targetDetectionsRef.current.filter(d => d.source === 'LOCAL');
        targetDetectionsRef.current = [...localDetections, ...updatedNetwork];

    }, 2000);
    
    return () => {
        clearInterval(broadcastInterval);
        clearInterval(receiveInterval);
    };
  }, [status]);

  return (
    <TacticalContext.Provider value={{
      detections, isVisionActive, toggleVision: () => setIsVisionActive(p => !p),
      fps, externalDevices, isBroadcasting, isReceiving
    }}>
      {children}
    </TacticalContext.Provider>
  );
};

export const useTactical = () => {
  const context = useContext(TacticalContext);
  if (!context) throw new Error("TacticalContext failure");
  return context;
};
