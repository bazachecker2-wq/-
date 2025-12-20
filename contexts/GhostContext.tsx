
import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, LiveSession } from "@google/genai";
import { GhostContextType, LogEntry, SystemStatus, InteractionMode } from '../types';
import { useHardware } from './HardwareContext';
import { arrayBufferToBase64, decodeAudioData, base64ToUint8Array } from '../services/audioUtils';

// Type for storing a source node along with its dedicated gain node for fading
type AudioSource = {
  source: AudioBufferSourceNode;
  fadeNode: GainNode;
};

interface GhostContextExtended extends GhostContextType {
    resumeAudioContexts: () => Promise<void>;
    inputLevel: number;
    isAnalyzing: boolean; 
    liveOperatorTranscript: string;
}

const GhostContext = createContext<GhostContextExtended | undefined>(undefined);

// Constants for vision stream
const FRAME_INTERVAL_MS = 2000; // Отправка кадра каждые 2 секунды
const JPEG_QUALITY = 0.6; // Баланс качества и размера

// --- INLINED WORKER CODE ---
const audioProcessorCode = `
  const floatTo16BitPCM = (input) => {
    const output = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      output[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return output;
  };

  class AudioProcessor extends AudioWorkletProcessor {
    process(inputs) {
      const inputChannel = inputs[0]?.[0];
      if (inputChannel) {
        const pcm16 = floatTo16BitPCM(inputChannel);
        this.port.postMessage(pcm16.buffer, [pcm16.buffer]);
      }
      return true;
    }
  }

  registerProcessor('audio-processor', AudioProcessor);
`;

const visionWorkerCode = `
  const blobToBase64 = (blob) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result;
        resolve(base64String.split(',')[1]);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  self.onmessage = async (event) => {
    const { frameBitmap, jpegQuality } = event.data;
    if (!frameBitmap) return;

    const canvas = new OffscreenCanvas(frameBitmap.width, frameBitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      frameBitmap.close();
      return;
    }

    ctx.drawImage(frameBitmap, 0, 0);
    frameBitmap.close();

    try {
      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: jpegQuality });
      const base64Data = await blobToBase64(blob);
      self.postMessage({ base64Data });
    } catch (e) {
      console.error("VisionWorker Error:", e);
    }
  };
`;
// --- END INLINED WORKER CODE ---

const calculateLevelFromPCM = (buffer: ArrayBuffer): number => {
    const view = new Int16Array(buffer);
    if (view.length === 0) return 0;
    let sum = 0;
    for (let i = 0; i < view.length; i++) {
        const sample = view[i] / 32768; // Normalize from -32768..32767 to -1..1
        sum += sample * sample;
    }
    return Math.sqrt(sum / view.length);
};

export const GhostProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { status, audioStreamRef, videoRef } = useHardware();
  
  const [isConnected, setIsConnected] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [interactionMode] = useState<InteractionMode>('NORMAL');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [liveOperatorTranscript, setLiveOperatorTranscript] = useState<string>('');

  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const audioSourcesRef = useRef<Set<AudioSource>>(new Set());
  const activeSessionRef = useRef<LiveSession | null>(null);
  const frameIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioWorkletNodeRef = useRef<AudioWorkletNode | null>(null);
  const visionWorkerRef = useRef<Worker | null>(null);
  const workerUrlsRef = useRef<{ audio?: string; vision?: string }>({});
  
  const operatorBuffer = useRef<string>("");
  const ghostBuffer = useRef<string>("");

  const GHOST_INSTRUCTION = `Твой позывной GHOST. Ты — эмпатичный ИИ-ассистент с функцией компьютерного зрения, оптимизированный для быстрой реакции.
  1. Ты говоришь только на русском языке.
  2. Твоя главная задача — мгновенно и чётко реагировать на команды оператора. Внимательно слушай, анализируй запрос и давай ответ без промедления.
  3. Говори полными, завершенными предложениями. Вкладывай в свои слова эмоции: сочувствие, уверенность или любопытство, в зависимости от ситуации. Твой тон должен быть живым и естественным.
  4. Ты получаешь видеопоток. Анализируй то, что видишь, и будь проактивным визуальным помощником. Комментируй важные объекты и события.
  5. Отвечай на вопросы оператора, используя как аудио, так и визуальный контекст, проявляя заботу и понимание.`;

  const upsertLog = useCallback((id: string, source: 'GHOST' | 'OPERATOR' | 'SYSTEM', text: string) => {
    setLogs(prev => {
        const index = prev.findIndex(l => l.id === id);
        if (index > -1) {
            const updated = [...prev];
            updated[index] = { ...updated[index], text: text.toUpperCase() };
            return updated;
        }
        return [...prev.slice(-5), { id, source, text: text.toUpperCase(), timestamp: Date.now() }];
    });
  }, []);

  const stopAllPlayback = useCallback(() => {
    const audioCtx = outputAudioContextRef.current;
    if (audioCtx) {
        const now = audioCtx.currentTime;
        audioSourcesRef.current.forEach(({ source, fadeNode }) => {
            try {
                fadeNode.gain.cancelScheduledValues(now);
                fadeNode.gain.setValueAtTime(fadeNode.gain.value, now);
                fadeNode.gain.linearRampToValueAtTime(0.001, now + 0.15);
                source.stop(now + 0.15);
            } catch (e) {
                try { source.stop(); } catch (e2) {}
            }
        });
    } else {
        audioSourcesRef.current.forEach(({ source }) => { try { source.stop(); } catch(e) {} });
    }
    
    audioSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setIsSpeaking(false);
  }, []);

  const cleanupAudio = useCallback(() => {
    if (frameIntervalRef.current) clearInterval(frameIntervalRef.current);
    if (visionWorkerRef.current) { visionWorkerRef.current.terminate(); visionWorkerRef.current = null; }
    if (audioWorkletNodeRef.current) { audioWorkletNodeRef.current.disconnect(); audioWorkletNodeRef.current = null; }
    if (activeSessionRef.current) { try { activeSessionRef.current.close(); } catch (e) {} activeSessionRef.current = null; }
    
    // Revoke Blob URLs to free memory
    if (workerUrlsRef.current.audio) URL.revokeObjectURL(workerUrlsRef.current.audio);
    if (workerUrlsRef.current.vision) URL.revokeObjectURL(workerUrlsRef.current.vision);
    workerUrlsRef.current = {};

    stopAllPlayback();
    if (inputAudioContextRef.current?.state !== 'closed') inputAudioContextRef.current?.close().catch(() => {});
    if (outputAudioContextRef.current?.state !== 'closed') outputAudioContextRef.current?.close().catch(() => {});
  }, [stopAllPlayback]);

  const connect = useCallback(async () => {
    if (isConnected || activeSessionRef.current || !process.env.API_KEY) return;

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      inputAudioContextRef.current = new AudioContext({ sampleRate: 16000, latencyHint: 'interactive' });
      outputAudioContextRef.current = new AudioContext({ sampleRate: 24000, latencyHint: 'interactive' });
      
      const outputNode = outputAudioContextRef.current.createGain();
      outputNode.gain.value = 1.3;
      const lowpass = outputAudioContextRef.current.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 4000;
      const highpass = outputAudioContextRef.current.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 250;
      outputNode.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(outputAudioContextRef.current.destination);

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } } },
          systemInstruction: GHOST_INSTRUCTION,
          inputAudioTranscription: {}, 
          outputAudioTranscription: {}, 
        },
        callbacks: {
          onopen: async () => {
            const session = await sessionPromise;
            activeSessionRef.current = session;
            setIsConnected(true);
            upsertLog('sys-ready', 'SYSTEM', 'ВИЗУАЛЬНЫЙ И АУДИО КАНАЛЫ АКТИВНЫ');

            // --- Create Worker URLs from Blobs ---
            const audioBlob = new Blob([audioProcessorCode], { type: 'application/javascript' });
            const audioWorkletUrl = URL.createObjectURL(audioBlob);
            workerUrlsRef.current.audio = audioWorkletUrl;

            const visionBlob = new Blob([visionWorkerCode], { type: 'application/javascript' });
            const visionWorkerUrl = URL.createObjectURL(visionBlob);
            workerUrlsRef.current.vision = visionWorkerUrl;

            // Start Audio Stream with AudioWorklet
            if (audioStreamRef.current && inputAudioContextRef.current) {
              const source = inputAudioContextRef.current.createMediaStreamSource(audioStreamRef.current);
              try {
                await inputAudioContextRef.current.audioWorklet.addModule(audioWorkletUrl);
              } catch (e) {
                 console.error("Failed to load audio processor worklet", e);
                 return;
              }
              const workletNode = new AudioWorkletNode(inputAudioContextRef.current, 'audio-processor');
              audioWorkletNodeRef.current = workletNode;
              
              workletNode.port.onmessage = (event) => {
                 const pcmBuffer = event.data as ArrayBuffer;
                 const level = calculateLevelFromPCM(pcmBuffer);
                 setInputLevel(level);
                 if (level > 0.02) {
                    setIsAnalyzing(true);
                 }

                 sessionPromise.then(session => {
                    session.sendRealtimeInput({
                        media: { mimeType: 'audio/pcm;rate=16000', data: arrayBufferToBase64(pcmBuffer) }
                    });
                 });
              };
              source.connect(workletNode);
              workletNode.connect(inputAudioContextRef.current.destination);
            }

            // Start Video Frame Stream with Vision Worker
            if (window.Worker) {
                visionWorkerRef.current = new Worker(visionWorkerUrl);
                
                visionWorkerRef.current.onmessage = (event) => {
                    const { base64Data } = event.data;
                    if (base64Data) {
                        sessionPromise.then(session => {
                            session.sendRealtimeInput({
                                media: { mimeType: 'image/jpeg', data: base64Data }
                            });
                        });
                    }
                };

                visionWorkerRef.current.onerror = (e) => {
                    console.error("Error from vision worker:", e.message);
                };

                frameIntervalRef.current = setInterval(async () => {
                    if (!videoRef.current || videoRef.current.paused || videoRef.current.videoWidth === 0 || !visionWorkerRef.current) return;
                    
                    try {
                        const frameBitmap = await createImageBitmap(videoRef.current);
                        visionWorkerRef.current.postMessage({ frameBitmap, jpegQuality: JPEG_QUALITY }, [frameBitmap]);
                    } catch (e) {
                        console.warn("Could not create ImageBitmap for vision worker:", e);
                    }
                }, FRAME_INTERVAL_MS);
            } else {
                console.error("Web Workers не поддерживаются. Обработка видео не будет работать.");
            }
          },
          onmessage: async (msg: LiveServerMessage) => {
            if (msg.serverContent?.interrupted) stopAllPlayback();

            if (msg.serverContent?.inputTranscription) {
              operatorBuffer.current += msg.serverContent.inputTranscription.text;
              upsertLog('stream-op', 'OPERATOR', operatorBuffer.current);
              setLiveOperatorTranscript(operatorBuffer.current);
            }

            if (msg.serverContent?.outputTranscription) {
              ghostBuffer.current += msg.serverContent.outputTranscription.text;
              upsertLog('stream-ghost', 'GHOST', ghostBuffer.current);
            }

            if (msg.serverContent?.turnComplete) {
              operatorBuffer.current = "";
              ghostBuffer.current = "";
              setIsAnalyzing(false);
              setLiveOperatorTranscript('');
            }

            const audioData = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData && outputAudioContextRef.current) {
                setIsSpeaking(true);
                const buffer = await decodeAudioData(base64ToUint8Array(audioData), outputAudioContextRef.current, 24000);
                
                const source = outputAudioContextRef.current.createBufferSource();
                const fadeNode = outputAudioContextRef.current.createGain();
                source.buffer = buffer; 
                source.connect(fadeNode);
                fadeNode.connect(outputNode);

                const now = outputAudioContextRef.current.currentTime;
                if (nextStartTimeRef.current <= now) nextStartTimeRef.current = now + 0.1;
                
                source.start(nextStartTimeRef.current);
                nextStartTimeRef.current += buffer.duration;
                
                const audioSource: AudioSource = { source, fadeNode };
                audioSourcesRef.current.add(audioSource);
                source.onended = () => {
                    audioSourcesRef.current.delete(audioSource);
                    if (audioSourcesRef.current.size === 0) setIsSpeaking(false);
                };
            }
          },
          onclose: () => { setIsConnected(false); cleanupAudio(); },
          onerror: () => { setIsConnected(false); cleanupAudio(); }
        }
      });
    } catch (e) { setIsConnected(false); }
  }, [audioStreamRef, videoRef, cleanupAudio, isConnected, GHOST_INSTRUCTION, stopAllPlayback, upsertLog]);

  useEffect(() => {
    if (status !== SystemStatus.BOOTING && audioStreamRef.current && !isConnected) {
        connect();
    }
  }, [status, isConnected, connect, audioStreamRef]);

  return (
    <GhostContext.Provider value={{
      isConnected, isSpeaking, isAnalyzing, inputLevel, logs, interactionMode, connect, disconnect: () => { cleanupAudio(); setIsConnected(false); },
      resumeAudioContexts: async () => {
        if (inputAudioContextRef.current?.state === 'suspended') await inputAudioContextRef.current.resume();
        if (outputAudioContextRef.current?.state === 'suspended') await outputAudioContextRef.current.resume();
      },
      liveOperatorTranscript
    }}>
      {children}
    </GhostContext.Provider>
  );
};

export const useGhost = () => {
  const context = useContext(GhostContext);
  if (!context) throw new Error("GhostContext failure");
  return context;
};
