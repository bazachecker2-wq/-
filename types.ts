

import React from 'react';

export type DetectionType = 'THREAT' | 'NEUTRAL' | 'FRIENDLY';
export type DetectionSource = 'LOCAL' | 'NETWORK';

export interface Detection {
  id: string; 
  class: string;
  score: number;
  bbox?: [number, number, number, number]; // Сделано необязательным для целей вне экрана
  timestamp: number;
  type: DetectionType;
  distance: number; 
  source: DetectionSource;
  unitId?: string; // ID устройства-отправителя
  isFocused?: boolean;
  segmentationProgress?: number;
  isSynced?: boolean; // Флаг подтверждения от других устройств
  offScreenDirection?: 'left' | 'right' | 'behind'; // Для меток вне поля зрения
}

export enum SystemStatus {
  BOOTING = 'BOOTING',
  STANDBY = 'STANDBY',
  ACTIVE = 'ACTIVE',
  ERROR = 'ERROR'
}

export type VisionMode = 'NORMAL' | 'NVG' | 'EMF';

export interface HardwareContextType {
  status: SystemStatus;
  videoRef: React.RefObject<HTMLVideoElement>;
  audioStreamRef: React.MutableRefObject<MediaStream | null>;
  error: string | null;
  initializeSystem: () => Promise<void>;
  enterStandby: () => void;
  resumeSystem: () => Promise<void>;
  cameraResolution: string;
  isStereoMode: boolean;
  toggleStereoMode: () => void;
  visionMode: VisionMode;
  setVisionMode: (mode: VisionMode) => void;
}

export interface ExternalDevice {
  id: string;
  name: string;
  type: 'DRONE' | 'UNIT' | 'SATELLITE';
  battery: number; 
  signal: number; 
  status: 'ONLINE' | 'ENGAGED' | 'OFFLINE' | 'RETURNING' | 'SYNCING';
  lastReceivedTarget?: string;
}

export interface TacticalContextType {
  detections: Detection[];
  isVisionActive: boolean;
  toggleVision: () => void;
  fps: number;
  externalDevices: ExternalDevice[]; 
  isBroadcasting: boolean;
  isReceiving: boolean;
}

export interface LogEntry {
  id: string;
  source: 'GHOST' | 'OPERATOR' | 'SYSTEM';
  text: string;
  timestamp: number;
}

export type InteractionMode = 'NORMAL' | 'MIMICRY';

export interface GhostContextType {
  isConnected: boolean;
  isSpeaking: boolean;
  logs: LogEntry[];
  interactionMode: InteractionMode;
  connect: () => void;
  disconnect: () => void;
}

export const GHOST_COLORS = {
  primary: '#00ff41',
  alert: '#ff0033',
  secondary: '#00ffff'
};
