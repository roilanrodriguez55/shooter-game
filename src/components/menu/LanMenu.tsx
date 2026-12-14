import React, { useState } from 'react';
import { Network, Play, Radar, RefreshCw, Server, Shield } from 'lucide-react';
import type { BotDifficulty, ConnectRequest, DiscoveredLanServer, RoomSettings } from '../../../shared/types.ts';
import { BackButton, DifficultyPicker, RangeField, inputCls, primaryBtn, secondaryBtn } from './ui.tsx';

interface Props {
  lanUrls: string[];
  room: RoomSettings | null;
  discoveredServers: DiscoveredLanServer[];
  scanningLan: boolean;
  onScanLan: () => void;
  onConnect: (req: ConnectRequest) => void;
  onBack: () => void;
}

const LanGuide: React.FC = () => (
  <div className="space-y-4 text-sm text-slate-300">
    <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
      <div className="flex items-center gap-2 font-semibold text-sky-400">
        <Server className="h-4 w-4" aria-hidden="true" />
        <span>Arquitectura LAN y Autodescubrimiento</span>
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
        El servidor anfitrión ejecuta Node.js + Express + WebSockets en el puerto 3000 y anuncia
        automáticamente la sala por UDP Broadcast (puerto 41234) y sondeo HTTP en la subred local para
        que otros equipos la detecten sin escribir la IP manualmente.
      </p>
    </div>

    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <Network className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <span>1. Iniciar Host y obtener IP</span>
        </div>
        <pre className="font-mono-tabular mt-2 overflow-x-auto rounded bg-slate-950 p-2 text-[11px] text-sky-300">
          {`npm install\nnpm run build && npm start\n# Windows: ipconfig\n# Linux:   ip -4 addr show`}
        </pre>
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <Shield className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <span>2. Firewall puertos 3000/TCP y 41234/UDP</span>
        </div>
        <pre className="font-mono-tabular mt-2 overflow-x-auto rounded bg-slate-950 p-2 text-[11px] text-amber-300">
          {`# Windows Admin:\nNew-NetFirewallRule -DisplayName "FPS 3000" -Direction Inbound -LocalPort 3000 -Protocol TCP -Action Allow\nNew-NetFirewallRule -DisplayName "FPS LAN UDP" -Direction Inbound -LocalPort 41234 -Protocol UDP -Action Allow`}
        </pre>
      </div>
    </div>

    <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 text-xs text-slate-400">
      <strong className="text-slate-200">Optimizaciones 60 FPS:</strong> InstancedMesh para coberturas y
      estructuras, escalado de pixelRatio y sombras configurables, interpolación de snapshots a 30 Hz y
      límite circular de decals.
    </div>
  </div>
);

export const LanMenu: React.FC<Props> = ({
  lanUrls,
  room,
  discoveredServers,
  scanningLan,
  onScanLan,
  onConnect,
  onBack
}) => {
  const [host, setHost] = useState(window.location.host);
  const [size, setSize] = useState(8);
  const [difficulty, setDifficulty] = useState<BotDifficulty>('normal');
  const [showGuide, setShowGuide] = useState(false);

  const displayUrls = room?.serverLanUrls?.length ? room.serverLanUrls : lanUrls;
  const botConfig = { count: size, difficulty, fill: true };
  const cleanHost = host.trim();

  return (
    <div className="mt-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackButton onClick={onBack} title="LAN" />
        <button
          type="button"
          aria-pressed={showGuide}
          onClick={() => setShowGuide((p) => !p)}
          className={`${secondaryBtn} !px-3 !py-1.5 text-xs`}
        >
          {showGuide ? 'Ocultar guía' : 'Guía Red LAN'}
        </button>
      </div>

      {showGuide && <LanGuide />}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="host-input" className="text-xs font-medium text-slate-400">
          Servidor LAN (IP:Puerto)
        </label>
        <input
          id="host-input"
          type="text"
          value={host}
          onChange={(e) => setHost(e.target.value)}
          placeholder="192.168.1.50:3000"
          className={`font-mono-tabular ${inputCls}`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <RangeField id="lan-size" label="Tamaño de partida" min={2} max={12} value={size} onChange={setSize} />
        <DifficultyPicker value={difficulty} onChange={setDifficulty} />
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={!cleanHost}
          onClick={() => onConnect({ host: cleanHost, room: null, botConfig, startNow: false })}
          className={`${secondaryBtn} flex-1`}
        >
          Solo conectar a la sala
        </button>
        <button
          type="button"
          disabled={!cleanHost}
          onClick={() => onConnect({ host: cleanHost, room: null, botConfig, startNow: true })}
          className={`${primaryBtn} flex-1`}
        >
          <Play className="h-4 w-4 fill-current" aria-hidden="true" /> Unirse e iniciar partida
        </button>
      </div>

      <section className="rounded-lg border border-slate-800 bg-slate-900/75 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Radar className="h-4 w-4 text-sky-400" aria-hidden="true" />
            Servidores LAN Autodetectados
          </h3>
          <button
            type="button"
            disabled={scanningLan}
            onClick={onScanLan}
            className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanningLan ? 'animate-spin text-sky-400' : ''}`} aria-hidden="true" />
            {scanningLan ? 'Buscando en LAN...' : 'Buscar Servidores LAN'}
          </button>
        </div>

        <div className="mt-2.5 space-y-2">
          {discoveredServers.length === 0 ? (
            <div className="rounded-md border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs text-slate-400">
              {scanningLan
                ? 'Escaneando red local (UDP 41234 y subred HTTP)...'
                : 'No se detectaron servidores aún. Pulsa Buscar Servidores LAN.'}
            </div>
          ) : (
            discoveredServers.map((srv) => {
              const isSelected = host === srv.connectHost;
              return (
                <div
                  key={srv.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs transition-colors ${
                    isSelected ? 'border-sky-500/60 bg-sky-500/10' : 'border-slate-800 bg-slate-950/70'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-100">
                      <span>{srv.name}</span>
                      {srv.isCurrentServer && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                          Este Servidor
                        </span>
                      )}
                      <span className="text-[11px] font-normal text-slate-400">
                        {srv.phase === 'playing' ? 'En partida' : 'En sala'}
                      </span>
                    </div>
                    <div className="font-mono-tabular mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span className="text-sky-300">{srv.lanUrls[0] || srv.connectHost}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {srv.playerCount} jug. / {srv.botCount} bots
                      </span>
                      {srv.latencyMs !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{srv.latencyMs} ms</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setHost(srv.connectHost)}
                      className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-300 whitespace-nowrap"
                    >
                      {isSelected ? 'Seleccionado' : 'Usar IP'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onConnect({ host: srv.connectHost, room: null, botConfig, startNow: true })}
                      className="rounded bg-sky-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-sky-300 whitespace-nowrap"
                    >
                      Unirse
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
          <span>IPs locales del host:</span>
          <span className="font-mono-tabular text-sky-300 select-text">
            {displayUrls.length > 0 ? displayUrls.join('  ·  ') : `http://${window.location.host}`}
          </span>
        </div>
      </section>
    </div>
  );
};
