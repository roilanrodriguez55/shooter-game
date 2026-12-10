import React, { useState } from 'react';
import { Monitor, Network, Play, Radar, RefreshCw, Server, Shield, Users } from 'lucide-react';
import type { BotDifficulty, DiscoveredLanServer, RoomSettings } from '../../shared/types.ts';
import type { QualityPreset } from '../engine/Renderer.ts';

interface LobbyModalProps {
  connected: boolean;
  playerId: string | null;
  room: RoomSettings | null;
  lanUrls: string[];
  discoveredServers: DiscoveredLanServer[];
  scanningLan: boolean;
  onScanLan: () => void;
  onSelectLanServer: (server: DiscoveredLanServer, autoConnect?: boolean) => void;
  nickname: string;
  setNickname: (v: string) => void;
  serverHost: string;
  setServerHost: (v: string) => void;
  botCount: number;
  setBotCount: (v: number) => void;
  botDifficulty: BotDifficulty;
  setBotDifficulty: (v: BotDifficulty) => void;
  sensitivity: number;
  setSensitivity: (v: number) => void;
  quality: QualityPreset;
  setQuality: (v: QualityPreset) => void;
  onConnect: () => void;
  onStartMatch: () => void;
  onQuickPlay: () => void;
}

export const LobbyModal: React.FC<LobbyModalProps> = ({
  connected,
  playerId,
  room,
  lanUrls,
  discoveredServers,
  scanningLan,
  onScanLan,
  onSelectLanServer,
  nickname,
  setNickname,
  serverHost,
  setServerHost,
  botCount,
  setBotCount,
  botDifficulty,
  setBotDifficulty,
  sensitivity,
  setSensitivity,
  quality,
  setQuality,
  onConnect,
  onStartMatch,
  onQuickPlay
}) => {
  const [showLanGuide, setShowLanGuide] = useState(false);

  const isHost = !room?.hostId || room.hostId === playerId;
  const displayUrls = room?.serverLanUrls?.length ? room.serverLanUrls : lanUrls;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#070b10]/78 p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-700/80 bg-[#0d131c]/95 p-6 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-wide text-slate-100">
              Sector 09: Tactical Arena
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>Multijugador LAN Autoritativo</span>
              <span aria-hidden="true">·</span>
              <span>60 Hz Simulación</span>
              <span aria-hidden="true">·</span>
              <span>Bots Tácticos A*</span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-medium">
            <span className={connected ? 'text-emerald-400' : 'text-slate-400'}>
              {connected ? `Conectado (${playerId})` : 'Sin conexión'}
            </span>
            <button
              type="button"
              onClick={() => setShowLanGuide((prev) => !prev)}
              className="rounded-md border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              {showLanGuide ? 'Volver a Sala' : 'Guía Red LAN'}
            </button>
          </div>
        </div>

        {showLanGuide ? (
          <div className="mt-5 space-y-4 text-sm text-slate-300">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-center gap-2 font-semibold text-sky-400">
                <Server className="h-4 w-4" />
                <span>Arquitectura LAN y Autodescubrimiento</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                El servidor anfitrión ejecuta Node.js + Express + WebSockets en el puerto 3000 y
                anuncia automáticamente la sala por UDP Broadcast (puerto 41234) y sondeo HTTP en la
                subred local para que otros equipos la detecten sin escribir la IP manualmente.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <Network className="h-4 w-4 text-sky-400" />
                  <span>1. Iniciar Host y obtener IP</span>
                </div>
                <pre className="font-mono-tabular mt-2 overflow-x-auto rounded bg-slate-950 p-2 text-[11px] text-sky-300">
                  {`npm install\nnpm run build && npm start\n# Windows: ipconfig\n# Linux:   ip -4 addr show`}
                </pre>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <Shield className="h-4 w-4 text-amber-400" />
                  <span>2. Firewall puertos 3000/TCP y 41234/UDP</span>
                </div>
                <pre className="font-mono-tabular mt-2 overflow-x-auto rounded bg-slate-950 p-2 text-[11px] text-amber-300">
                  {`# Windows Admin:\nNew-NetFirewallRule -DisplayName "FPS 3000" -Direction Inbound -LocalPort 3000 -Protocol TCP -Action Allow\nNew-NetFirewallRule -DisplayName "FPS LAN UDP" -Direction Inbound -LocalPort 41234 -Protocol UDP -Action Allow`}
                </pre>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 text-xs text-slate-400">
              <strong className="text-slate-200">Optimizaciones 60 FPS:</strong> InstancedMesh para
              coberturas y estructuras, escalado de pixelRatio y sombras configurables, interpolación de
              snapshots a 30 Hz y límite circular de decals.
            </div>
          </div>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="nickname-input" className="text-xs font-medium text-slate-400">
                  Apodo del operador
                </label>
                <input
                  id="nickname-input"
                  type="text"
                  maxLength={18}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500 select-text"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="host-input" className="text-xs font-medium text-slate-400">
                  Servidor LAN (IP:Puerto)
                </label>
                <input
                  id="host-input"
                  type="text"
                  value={serverHost}
                  onChange={(e) => setServerHost(e.target.value)}
                  placeholder="192.168.1.50:3000"
                  className="font-mono-tabular rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500 select-text"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="bots-range" className="flex justify-between text-xs font-medium text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" /> Bots Tácticos
                  </span>
                  <span className="font-mono-tabular text-slate-200">{botCount}</span>
                </label>
                <input
                  id="bots-range"
                  type="range"
                  min={0}
                  max={10}
                  value={botCount}
                  disabled={connected && !isHost}
                  onChange={(e) => setBotCount(Number(e.target.value))}
                  className="accent-sky-500"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-slate-400">Dificultad de Bots</span>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
                  {(['easy', 'normal', 'hard'] as BotDifficulty[]).map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      disabled={connected && !isHost}
                      onClick={() => setBotDifficulty(diff)}
                      className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        botDifficulty === diff
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {diff === 'easy' ? 'Fácil' : diff === 'normal' ? 'Normal' : 'Difícil'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="sens-range" className="flex justify-between text-xs font-medium text-slate-400">
                  <span>Sensibilidad ratón</span>
                  <span className="font-mono-tabular text-slate-200">{sensitivity.toFixed(1)}</span>
                </label>
                <input
                  id="sens-range"
                  type="range"
                  min={0.2}
                  max={2.5}
                  step={0.1}
                  value={sensitivity}
                  onChange={(e) => setSensitivity(Number(e.target.value))}
                  className="accent-sky-500"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  <Monitor className="h-3.5 w-3.5" /> Calidad Gráfica
                </span>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
                  {(['low', 'medium', 'high'] as QualityPreset[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuality(q)}
                      className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        quality === q
                          ? 'bg-slate-700 text-slate-100'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {q === 'low' ? 'Baja' : q === 'medium' ? 'Media' : 'Alta'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* LAN Auto-discovery panel */}
            <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/75 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                  <Radar className="h-4 w-4 text-sky-400" />
                  <span>Servidores LAN Autodetectados</span>
                </div>
                <button
                  type="button"
                  disabled={scanningLan}
                  onClick={onScanLan}
                  className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${scanningLan ? 'animate-spin text-sky-400' : ''}`} />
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
                    const isSelected = serverHost === srv.connectHost;
                    return (
                      <div
                        key={srv.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs transition-colors ${
                          isSelected
                            ? 'border-sky-500/60 bg-sky-500/10'
                            : 'border-slate-800 bg-slate-950/70'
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
                            onClick={() => onSelectLanServer(srv, false)}
                            className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
                          >
                            {isSelected ? 'Seleccionado' : 'Usar IP'}
                          </button>
                          {!connected && (
                            <button
                              type="button"
                              onClick={() => onSelectLanServer(srv, true)}
                              className="rounded bg-sky-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0"
                            >
                              Unirse
                            </button>
                          )}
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
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              {!connected ? (
                <>
                  <button
                    type="button"
                    onClick={onConnect}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
                  >
                    Solo Conectar a Sala
                  </button>
                  <button
                    type="button"
                    onClick={onQuickPlay}
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Conectar e Iniciar Partida
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onStartMatch}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Entrar a la Arena
                </button>
              )}
            </div>

            <div className="mt-4 border-t border-slate-800 pt-3 text-xs leading-relaxed text-slate-400">
              <strong className="text-slate-300">Controles:</strong> WASD Mover · Shift Esprintar ·
              C/Ctrl Agacharse · Espacio Saltar · Click Izq Disparar · Click Der Apuntar (ADS) ·
              R Recargar · 1/2 Cambiar Arma · Tab Marcador · Esc Menú
            </div>
          </>
        )}
      </div>
    </div>
  );
};
