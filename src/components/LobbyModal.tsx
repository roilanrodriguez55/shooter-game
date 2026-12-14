import React, { useState } from 'react';
import type { ConnectRequest, DiscoveredLanServer, RoomSettings } from '../../shared/types.ts';
import type { QualityPreset } from '../engine/Renderer.ts';
import { LanMenu } from './menu/LanMenu.tsx';
import { MainMenu, type Screen } from './menu/MainMenu.tsx';
import { OnlineMenu } from './menu/OnlineMenu.tsx';
import { PracticeMenu } from './menu/PracticeMenu.tsx';
import { RoomPanel } from './menu/RoomPanel.tsx';

interface LobbyModalProps {
  connected: boolean;
  playerId: string | null;
  room: RoomSettings | null;
  lanUrls: string[];
  discoveredServers: DiscoveredLanServer[];
  scanningLan: boolean;
  onScanLan: () => void;
  nickname: string;
  setNickname: (v: string) => void;
  sensitivity: number;
  setSensitivity: (v: number) => void;
  quality: QualityPreset;
  setQuality: (v: QualityPreset) => void;
  onConnect: (req: ConnectRequest) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  lastError: string | null;
}

export const LobbyModal: React.FC<LobbyModalProps> = (props) => {
  const [screen, setScreen] = useState<Screen>('main');
  const back = () => setScreen('main');

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#070b10]/78 p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-700/80 bg-[#0d131c]/95 p-6 shadow-2xl">
        <div className="border-b border-slate-800 pb-4">
          <h1 className="font-display text-2xl font-bold tracking-wide text-slate-100">
            Sector 09: Tactical Arena
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>Multijugador Autoritativo</span>
            <span aria-hidden="true">·</span>
            <span>60 Hz Simulación</span>
            <span aria-hidden="true">·</span>
            <span>Bots Tácticos A*</span>
          </div>
        </div>

        {props.lastError && (
          <div role="alert" className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {props.lastError}
          </div>
        )}

        {props.connected ? (
          <RoomPanel
            room={props.room}
            playerId={props.playerId}
            onStartMatch={props.onStartMatch}
            onLeaveRoom={props.onLeaveRoom}
          />
        ) : screen === 'practice' ? (
          <PracticeMenu nickname={props.nickname} onConnect={props.onConnect} onBack={back} />
        ) : screen === 'lan' ? (
          <LanMenu
            lanUrls={props.lanUrls}
            room={props.room}
            discoveredServers={props.discoveredServers}
            scanningLan={props.scanningLan}
            onScanLan={props.onScanLan}
            onConnect={props.onConnect}
            onBack={back}
          />
        ) : screen === 'online' ? (
          <OnlineMenu nickname={props.nickname} onConnect={props.onConnect} onBack={back} />
        ) : (
          <MainMenu
            onNavigate={setScreen}
            nickname={props.nickname}
            setNickname={props.setNickname}
            sensitivity={props.sensitivity}
            setSensitivity={props.setSensitivity}
            quality={props.quality}
            setQuality={props.setQuality}
          />
        )}
      </div>
    </div>
  );
};
