import React, { useEffect, useState } from 'react';
import { Play, Plus } from 'lucide-react';
import type { BotDifficulty, ConnectRequest, RoomListing, RoomVisibility } from '../../../shared/types.ts';
import { listRooms } from '../../network/RoomApi.ts';
import { practiceRequest } from './PracticeMenu.tsx';
import { BackButton, DifficultyPicker, RangeField, inputCls, primaryBtn, secondaryBtn } from './ui.tsx';

interface Props {
  nickname: string;
  onConnect: (req: ConnectRequest) => void;
  onBack: () => void;
}

export const OnlineMenu: React.FC<Props> = ({ nickname, onConnect, onBack }) => {
  const [host, setHost] = useState(window.location.host);
  const [rooms, setRooms] = useState<RoomListing[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState(`Sala de ${nickname}`);
  const [visibility, setVisibility] = useState<RoomVisibility>('public');
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [size, setSize] = useState(8);
  const [difficulty, setDifficulty] = useState<BotDifficulty>('normal');
  const [practiceBots, setPracticeBots] = useState(5);

  const cleanHost = host.trim();

  // Poll the public room list every 3 s while this screen is mounted.
  useEffect(() => {
    if (!cleanHost) return;
    let alive = true;
    const load = async () => {
      try {
        const list = await listRooms(cleanHost);
        if (!alive) return;
        setRooms(list);
        setListError(null);
      } catch (err) {
        if (!alive) return;
        setRooms([]);
        setListError(err instanceof Error ? err.message : 'No se pudo obtener la lista de salas');
      }
    };
    void load();
    const timer = setInterval(() => void load(), 3000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [cleanHost]);

  const botConfig = { count: size, difficulty, fill: true };

  return (
    <div className="mt-5 space-y-5">
      <BackButton onClick={onBack} title="Online" />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="online-host" className="text-xs font-medium text-slate-400">
          Servidor
        </label>
        <input
          id="online-host"
          type="text"
          value={host}
          onChange={(e) => setHost(e.target.value)}
          className={`font-mono-tabular ${inputCls}`}
        />
      </div>

      <section aria-labelledby="online-rooms" className="rounded-lg border border-slate-800 bg-slate-900/75 p-3.5">
        <h3 id="online-rooms" className="text-xs font-semibold text-slate-200">
          Salas públicas
        </h3>
        <div className="mt-2.5 space-y-2" aria-live="polite">
          {listError ? (
            <div role="alert" className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {listError}
            </div>
          ) : rooms.length === 0 ? (
            <div className="rounded-md border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs text-slate-400">
              No hay salas públicas. Crea una abajo.
            </div>
          ) : (
            rooms.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-100">{r.name}</div>
                  <div className="font-mono-tabular mt-0.5 text-[11px] text-slate-400">
                    {r.playerCount}/{r.maxPlayers} jug. · {r.botCount} bots ·{' '}
                    {r.phase === 'playing' ? 'En partida' : 'En sala'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={r.playerCount >= r.maxPlayers}
                  onClick={() =>
                    onConnect({
                      host: cleanHost,
                      room: r.id,
                      botConfig: { count: 0, difficulty: 'normal', fill: true },
                      startNow: true
                    })
                  }
                  className="rounded bg-sky-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-50 whitespace-nowrap"
                >
                  Unirse
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onConnect({
            host: cleanHost,
            room: code,
            botConfig: { count: 0, difficulty: 'normal', fill: true },
            startNow: true
          });
        }}
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="room-code" className="text-xs font-medium text-slate-400">
            Unirse por código
          </label>
          <input
            id="room-code"
            type="text"
            maxLength={5}
            minLength={5}
            required
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className={`font-mono-tabular w-32 tracking-widest uppercase ${inputCls}`}
          />
        </div>
        <button type="submit" disabled={!cleanHost} className={secondaryBtn}>
          Unirse
        </button>
      </form>

      <form
        className="space-y-4 rounded-lg border border-slate-800 bg-slate-900/60 p-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          onConnect({
            host: cleanHost,
            room: null,
            create: { name: name.trim(), visibility, maxPlayers, botConfig },
            botConfig,
            startNow: false
          });
        }}
      >
        <h3 className="text-xs font-semibold text-slate-200">Crear sala</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="room-name" className="text-xs font-medium text-slate-400">
              Nombre
            </label>
            <input
              id="room-name"
              type="text"
              required
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputCls}
            />
          </div>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-xs font-medium text-slate-400">Visibilidad</legend>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900 p-1">
              {(['public', 'private'] as RoomVisibility[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={visibility === v}
                  onClick={() => setVisibility(v)}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-300 ${
                    visibility === v ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {v === 'public' ? 'Pública' : 'Privada'}
                </button>
              ))}
            </div>
          </fieldset>
          <RangeField id="room-max" label="Máx. jugadores" min={2} max={12} value={maxPlayers} onChange={setMaxPlayers} />
          <RangeField id="room-size" label="Tamaño de partida (relleno de bots)" min={2} max={12} value={size} onChange={setSize} />
          <DifficultyPicker value={difficulty} onChange={setDifficulty} />
        </div>
        <button type="submit" disabled={!cleanHost} className={`${primaryBtn} w-full`}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Crear sala
        </button>
      </form>

      <div className="flex flex-wrap items-end gap-3 border-t border-slate-800 pt-4">
        <div className="min-w-40 flex-1">
          <RangeField id="online-practice-bots" label="Bots de práctica" min={0} max={10} value={practiceBots} onChange={setPracticeBots} />
        </div>
        <button
          type="button"
          disabled={!cleanHost}
          onClick={() => onConnect(practiceRequest(cleanHost, nickname, practiceBots, difficulty))}
          className={secondaryBtn}
        >
          <Play className="h-4 w-4 fill-current" aria-hidden="true" /> Práctica en este servidor
        </button>
      </div>
    </div>
  );
};
