import React, { useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';
import type { RoomSettings } from '../../../shared/types.ts';
import { primaryBtn, secondaryBtn } from './ui.tsx';

interface Props {
  room: RoomSettings | null;
  playerId: string | null;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

export const RoomPanel: React.FC<Props> = ({ room, playerId, onStartMatch, onLeaveRoom }) => {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.roomId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable (insecure context): the code stays visible and selectable
    }
  };

  return (
    <div className="mt-5 space-y-4">
      <div className="text-xs font-medium text-emerald-400">Conectado ({playerId})</div>
      {room ? (
        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-slate-800 bg-slate-900/70 p-4 text-sm">
          <div className="col-span-2">
            <dt className="text-xs text-slate-400">Sala</dt>
            <dd className="font-display text-lg font-bold text-slate-100">{room.roomName}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Código</dt>
            <dd className="flex items-center gap-2">
              <span className="font-mono-tabular text-base font-bold tracking-widest text-sky-300 select-text">
                {room.roomId}
              </span>
              <button
                type="button"
                onClick={copy}
                aria-label="Copiar código de sala"
                className="rounded border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-300"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
              <span role="status" className="sr-only">
                {copied ? 'Código copiado' : ''}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Visibilidad</dt>
            <dd className="text-slate-200">{room.visibility === 'public' ? 'Pública' : 'Privada'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Jugadores (máx.)</dt>
            <dd className="text-slate-200">{room.maxPlayers}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Bots</dt>
            <dd className="text-slate-200">
              {room.botConfig.fill ? `relleno hasta ${room.botConfig.count}` : room.botConfig.count} (
              {room.botConfig.difficulty})
            </dd>
          </div>
        </dl>
      ) : (
        <p className="text-sm text-slate-400">Cargando sala...</p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={onStartMatch} className={`${primaryBtn} flex-1`}>
          <Play className="h-4 w-4 fill-current" aria-hidden="true" /> Entrar a la Arena
        </button>
        <button type="button" onClick={onLeaveRoom} className={`${secondaryBtn} flex-1`}>
          Salir de la sala
        </button>
      </div>
    </div>
  );
};
