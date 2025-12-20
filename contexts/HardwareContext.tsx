
import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { SystemStatus, HardwareContextType, VisionMode } from '../types';

const HardwareContext = createContext<HardwareContextType | undefined>(undefined);

export const HardwareProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<SystemStatus>(SystemStatus.BOOTING);
  const [error, setError] = useState<string | null>(null);
  const [cameraResolution, setCameraResolution] = useState<string>('N/A');
  const [isStereoMode, setIsStereoMode] = useState(false);
  const [visionMode, setVisionMode] = useState<VisionMode>('NORMAL');
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);

  const stopHardware = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach(track => track.stop());
        audioStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async (): Promise<void> => {
    stopHardware();
    setError(null);
    console.log("[GHOST] ИНИЦИАЛИЗАЦИЯ СИСТЕМЫ ПЕРЕХВАТА ВИДЕО (VR OPTIMIZED)...");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError("КРИТИЧЕСКАЯ ОШИБКА: СРЕДА НЕ ПОДДЕРЖИВАЕТ MEDIA API");
        setStatus(SystemStatus.ERROR);
        return;
    }

    try {
        // VR браузеры требуют предварительного запроса для перечисления устройств
        let devices: MediaDeviceInfo[] = [];
        try {
            const tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            tempStream.getTracks().forEach(t => t.stop());
            devices = await navigator.mediaDevices.enumerateDevices();
        } catch (e) {
            console.warn("[GHOST] ОШИБКА ПРЕДВАРИТЕЛЬНОГО ЗАПРОСА РАЗРЕШЕНИЙ", e);
        }

        const videoDevices = devices.filter(d => d.kind === 'videoinput');
        console.log(`[GHOST] ОБНАРУЖЕНО СЕНСОРОВ: ${videoDevices.length}`);
        
        // Поиск камер passthrough (часто в Quest они имеют специфические метки)
        const passthroughCamera = videoDevices.find(d => 
          d.label.toLowerCase().includes('passthrough') || 
          d.label.toLowerCase().includes('environment') ||
          d.label.toLowerCase().includes('back')
        );

        const constraintSets: Array<{ label: string, constraints: MediaStreamConstraints }> = [
            // Приоритет 1: Конкретное устройство, если оно похоже на камеру окружения
            ...(passthroughCamera ? [{
                label: `PASSTHROUGH SENSOR: ${passthroughCamera.label}`,
                constraints: { 
                  video: { 
                    deviceId: { exact: passthroughCamera.deviceId },
                    width: { ideal: 1920 },
                    height: { ideal: 1080 }
                  } 
                }
            }] : []),
            // Приоритет 2: Стандартный environment режим
            {
                label: "VR ENVIRONMENT MODE",
                constraints: { 
                  video: { 
                    facingMode: { ideal: "environment" },
                    width: { ideal: 1280 }, 
                    height: { ideal: 720 } 
                  } 
                }
            },
            // Приоритет 3: Любое доступное видеоустройство (напр. Quest 3 может выдавать только одну камеру)
            ...(videoDevices.length > 0 ? [{
                label: `PRIMARY SENSOR: ${videoDevices[0].label || 'CAM-01'}`,
                constraints: { video: { deviceId: { exact: videoDevices[0].deviceId } } }
            }] : []),
            // Fallback
            { label: "GENERIC FALLBACK", constraints: { video: true } }
        ];

        let activeStream: MediaStream | null = null;
        let lastError: any = null;

        for (const set of constraintSets) {
            try {
                console.log(`[GHOST] ПОПЫТКА ПОДКЛЮЧЕНИЯ: ${set.label}...`);
                activeStream = await navigator.mediaDevices.getUserMedia(set.constraints);
                console.log(`[GHOST] КАНАЛ ${set.label} УСТАНОВЛЕН`);
                break;
            } catch (err) {
                lastError = err;
                console.warn(`[GHOST] СБОЙ КАНАЛА ${set.label}:`, err);
            }
        }

        if (!activeStream) throw lastError || new Error("ВИДЕОСЕНСОРЫ НЕ ОТВЕЧАЮТ");

        streamRef.current = activeStream;

        // Инициализация аудио
        try {
            audioStreamRef.current = await navigator.mediaDevices.getUserMedia({ 
                audio: { echoCancellation: true, noiseSuppression: true } 
            });
            console.log("[GHOST] АУДИОЛИНК АКТИВИРОВАН");
        } catch (micErr) {
            console.warn("[GHOST] ОШИБКА МИКРОФОНА");
        }

        if (videoRef.current) {
            videoRef.current.srcObject = activeStream;
            
            // Критично для iOS и некоторых VR браузеров
            videoRef.current.setAttribute('playsinline', 'true');
            videoRef.current.muted = true; 

            // Ожидание реальных данных (Quest часто долго "просыпается")
            await new Promise((resolve, reject) => {
                const start = Date.now();
                const check = () => {
                    if (videoRef.current && videoRef.current.videoWidth > 0) {
                        resolve(null);
                    } else if (Date.now() - start > 8000) {
                        reject(new Error("ТАЙМАУТ СЕНСОРА: НЕТ ДАННЫХ"));
                    } else {
                        requestAnimationFrame(check);
                    }
                };
                check();
            });

            try {
                await videoRef.current.play();
                const { videoWidth, videoHeight } = videoRef.current;
                setCameraResolution(`${videoWidth}x${videoHeight}`);
                setStatus(SystemStatus.ACTIVE);
            } catch (playErr) {
                console.warn("[GHOST] ТРЕБУЕТСЯ ЖЕСТ ДЛЯ ЗАПУСКА ПОТОКА");
                setStatus(SystemStatus.ACTIVE); 
            }
        }
    } catch (err: any) {
        console.error("[GHOST] КРИТИЧЕСКАЯ ОШИБКА ОБОРУДОВАНИЯ:", err);
        let msg = "ОШИБКА СЕНСОРНОЙ СЕТИ";
        if (err.name === 'NotAllowedError') msg = "ДОСТУП К КАМЕРЕ ЗАПРЕЩЕН";
        else if (err.name === 'NotFoundError') msg = "СЕНСОРЫ НЕ НАЙДЕНЫ";
        else if (err.message) msg = err.message.toUpperCase();

        setError(msg);
        setStatus(SystemStatus.ERROR);
    }
  }, [stopHardware]);

  const initializeSystem = useCallback(async () => {
    setStatus(SystemStatus.BOOTING);
    setError(null);
    await startCamera();
  }, [startCamera]);

  return (
    <HardwareContext.Provider value={{ 
      status, videoRef, audioStreamRef, error, initializeSystem, 
      enterStandby: stopHardware, resumeSystem: initializeSystem,
      cameraResolution, isStereoMode, toggleStereoMode: () => setIsStereoMode(p => !p),
      visionMode, setVisionMode
    }}>
      {children}
    </HardwareContext.Provider>
  );
};

export const useHardware = () => {
  const context = useContext(HardwareContext);
  if (!context) throw new Error("HardwareContext failure");
  return context;
};
