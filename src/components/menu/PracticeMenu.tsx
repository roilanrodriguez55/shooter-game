import React, { useState } from 'react';
import { Play } from 'lucide-react';
import type { BotDifficulty, ConnectRequest } from '../../../shared/types.ts';
import { BackButton, DifficultyPicker, RangeField, inputCls, primaryBtn } from './ui.tsx';

interface Props {
  nickname: string;
  onConnect: (req: ConnectRequest) => void;
  onBack: () => void;
}

// Shared with OnlineMenu's "Práctica en este servidor".
export const practiceRequest = (
  host: string | null,
  nickname: string,
  count: number,
  difficulty: BotDifficulty
): ConnectRequest => {
  const botConfig = { count, difficulty, fill: false };
  return {
    host,
    room: null,
    create: host
      ? { name: `Práctica de ${nickname}`, visibility: 'private', maxPlayers: 1, botConfig }
      : undefined,
    botConfig,
    startNow: true
  };
};

export const PracticeMenu: React.FC<Props> = ({ nickname, onConnect, onBack }) => {
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<BotDifficulty>('normal');
  const [onServer, setOnServer] = useState(false);
  const [host, setHost] = useState(window.location.host);

  return (
    <div className="mt-5 space-y-5">
      <BackButton onClick={onBack} title="Práctica" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RangeField id="practice-bots" label="Bots tácticos" min={0} max={10} value={count} onChange={setCount} />
        <DifficultyPicker value={difficulty} onChange={setDifficulty} />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-medium text-slate-400">Dónde jugar</legend>
        <label className="flex items-center gap-2 text-sm text-slate-200">
          <input type="radio" name="practice-where" checked={!onServer} onChange={() => setOnServer(false)} className="accent-sky-500" />
          En este navegador (sin servidor)
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-200">
          <input type="radio" name="practice-where" checked={onServer} onChange={() => setOnServer(true)} className="accent-sky-500" />
          En un servidor
        </label>
        {onServer && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="practice-host" className="text-xs font-medium text-slate-400">
              Servidor
            </label>
            <input
              id="practice-host"
              type="text"
              value={host}
              onChange={(e) => setHost(e.target.value)}
              className={`font-mono-tabular ${inputCls}`}
            />
          </div>
        )}
      </fieldset>

      <button
        type="button"
        disabled={onServer && !host.trim()}
        onClick={() => onConnect(practiceRequest(onServer ? host.trim() : null, nickname, count, difficulty))}
        className={`${primaryBtn} w-full`}
      >
        <Play className="h-4 w-4 fill-current" aria-hidden="true" /> Empezar práctica
      </button>
    </div>
  );
};
