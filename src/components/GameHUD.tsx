import React from 'react';
import { WEAPONS } from '../../shared/constants.ts';
import type { EntityState, KillEventMessage, WeaponId } from '../../shared/types.ts';

export interface KillFeedItem extends KillEventMessage {
  uid: string;
}

interface GameHUDProps {
  localEntity: EntityState | undefined;
  allEntities: EntityState[];
  pingMs: number;
  crosshairGapPx: number;
  ads: boolean;
  hitmarkerActive: boolean;
  hitmarkerCrit: boolean;
  hitmarkerKill: boolean;
  damageFlash: boolean;
  damageDirDeg: number | null;
  killBannerText: string;
  ammoPickupText: string;
  killfeed: KillFeedItem[];
  scoreboardOpen: boolean;
  onToggleScoreboard: () => void;
  onOpenLobby: () => void;
  onRespawnClick: () => void;
  onSwitchWeapon: (w: WeaponId) => void;
  pointerLocked: boolean;
  lastKillerName: string;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  localEntity,
  allEntities,
  pingMs,
  crosshairGapPx,
  ads,
  hitmarkerActive,
  hitmarkerCrit,
  hitmarkerKill,
  damageFlash,
  damageDirDeg,
  killBannerText,
  ammoPickupText,
  killfeed,
  scoreboardOpen,
  onToggleScoreboard,
  onOpenLobby,
  onRespawnClick,
  onSwitchWeapon,
  pointerLocked,
  lastKillerName
}) => {
  const hp = localEntity ? Math.ceil(localEntity.hp) : 100;
  const maxHp = localEntity ? localEntity.maxHp : 100;
  const hpPct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
  const activeWeapon = localEntity?.activeWeapon ?? 'rifle';
  const spec = WEAPONS[activeWeapon];
  const weaponState = localEntity?.weapons[activeWeapon] ?? {
    mag: spec.magSize,
    reserve: spec.reserveMax
  };

  const sortedEntities = [...allEntities].sort(
    (a, b) => b.score - a.score || b.kills - a.kills || a.deaths - b.deaths
  );
  const myRank = localEntity
    ? sortedEntities.findIndex((e) => e.id === localEntity.id) + 1
    : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Damage vignette */}
      <div
        className="fixed inset-0 transition-shadow duration-150"
        style={{
          boxShadow: damageFlash
            ? 'inset 0 0 110px rgba(239, 68, 68, 0.72)'
            : 'inset 0 0 90px rgba(239, 68, 68, 0)'
        }}
      />

      {/* Directional incoming damage indicator around center reticle */}
      {damageDirDeg !== null && (
        <div
          className="fixed top-1/2 left-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 transition-opacity duration-150"
          style={{ transform: `translate(-50%, -50%) rotate(${damageDirDeg}deg)` }}
        >
          <div className="mx-auto h-3 w-12 rounded-full bg-gradient-to-b from-red-500/90 to-red-500/0 shadow-[0_0_12px_rgba(239,68,68,0.8)]" />
        </div>
      )}

      {/* Dynamic expanding crosshair */}
      <div
        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 transition-opacity duration-100"
        style={{ opacity: ads ? 0.25 : 1 }}
      >
        <span className="absolute top-1/2 left-1/2 h-[3px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/95" />
        <span
          className="absolute left-[-1px] h-[9px] w-[2px] bg-white/90 shadow-[0_0_2px_rgba(0,0,0,0.9)]"
          style={{ bottom: `${Math.round(crosshairGapPx)}px` }}
        />
        <span
          className="absolute left-[-1px] h-[9px] w-[2px] bg-white/90 shadow-[0_0_2px_rgba(0,0,0,0.9)]"
          style={{ top: `${Math.round(crosshairGapPx)}px` }}
        />
        <span
          className="absolute top-[-1px] h-[2px] w-[9px] bg-white/90 shadow-[0_0_2px_rgba(0,0,0,0.9)]"
          style={{ right: `${Math.round(crosshairGapPx)}px` }}
        />
        <span
          className="absolute top-[-1px] h-[2px] w-[9px] bg-white/90 shadow-[0_0_2px_rgba(0,0,0,0.9)]"
          style={{ left: `${Math.round(crosshairGapPx)}px` }}
        />
      </div>

      {/* Hitmarker (white = hit, amber = headshot crit, bold red = kill confirm) */}
      {hitmarkerActive && (
        <div
          className={`fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 transition-transform duration-75 ${
            hitmarkerKill ? 'h-8 w-8 scale-110' : hitmarkerCrit ? 'h-7 w-7 scale-105' : 'h-6 w-6'
          }`}
        >
          <span
            className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-45 ${
              hitmarkerKill
                ? 'h-[3px] w-7 bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.9)]'
                : hitmarkerCrit
                  ? 'h-[3px] w-6 bg-amber-400 shadow-[0_0_5px_rgba(251,191,36,0.8)]'
                  : 'h-[2px] w-5 bg-white shadow-[0_0_3px_rgba(0,0,0,0.85)]'
            }`}
          />
          <span
            className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-45 ${
              hitmarkerKill
                ? 'h-[3px] w-7 bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.9)]'
                : hitmarkerCrit
                  ? 'h-[3px] w-6 bg-amber-400 shadow-[0_0_5px_rgba(251,191,36,0.8)]'
                  : 'h-[2px] w-5 bg-white shadow-[0_0_3px_rgba(0,0,0,0.85)]'
            }`}
          />
        </div>
      )}

      {/* Compact transient kill confirm below center */}
      {killBannerText && localEntity?.alive && (
        <div className="font-mono-tabular fixed top-[calc(50%+44px)] left-1/2 -translate-x-1/2 text-[11px] font-bold tracking-wider text-amber-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
          {killBannerText}
        </div>
      )}

      {/* Compact reload bar below crosshair */}
      {localEntity?.alive && localEntity.reloading && (
        <div className="fixed top-[calc(50%+28px)] left-1/2 w-24 -translate-x-1/2">
          <div className="h-1 w-full overflow-hidden rounded-full bg-slate-900/85">
            <div
              className="h-full bg-sky-400"
              style={{ width: `${Math.round(localEntity.reloadProgress * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Top-left compact utility + score bar (zero FOV clutter) */}
      <div className="fixed top-3 left-4 z-20 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
        <span className="font-mono-tabular rounded border border-slate-700/70 bg-[#0d131c]/82 px-2 py-1">
          {pingMs} ms
        </span>
        {localEntity && (
          <div className="font-mono-tabular flex items-center gap-2 rounded border border-slate-700/70 bg-[#0d131c]/82 px-2.5 py-1 text-slate-200">
            {myRank > 0 && <span className="font-bold text-sky-400">#{myRank}</span>}
            <span>
              <strong className="text-amber-300">{localEntity.score}</strong> pts
            </span>
            <span className="text-slate-600">|</span>
            <span>{localEntity.kills}B</span>
            <span>{localEntity.assists}A</span>
            <span className="text-slate-400">{localEntity.deaths}M</span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleScoreboard}
          className="pointer-events-auto rounded border border-slate-700/70 bg-[#0d131c]/82 px-2.5 py-1 font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          Marcador [Tab]
        </button>
        <button
          type="button"
          onClick={onOpenLobby}
          className="pointer-events-auto rounded border border-slate-700/70 bg-[#0d131c]/82 px-2.5 py-1 font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          Menú
        </button>
      </div>

      {/* Top-right killfeed */}
      <div className="fixed top-4 right-5 flex flex-col items-end gap-1.5">
        {killfeed.map((ev) => (
          <div
            key={ev.uid}
            className={`rounded-md border px-3 py-1.5 text-xs bg-[#0d131c]/88 ${
              ev.headshot ? 'border-red-500/60 text-red-200' : 'border-slate-700/70 text-slate-200'
            }`}
          >
            <span className="font-semibold">{ev.killerName}</span>
            <span className="mx-1.5 text-slate-400">
              ({WEAPONS[ev.weaponId].shortName}
              {ev.headshot ? ' · Crítico' : ''})
            </span>
            <span className="font-semibold">{ev.victimName}</span>
          </div>
        ))}
      </div>

      {/* Pointer lock subtle prompt */}
      {!pointerLocked && localEntity?.alive && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 rounded-lg border border-sky-500/35 bg-[#0d131c]/90 px-4 py-2 text-xs text-slate-200">
          Haz clic para fijar mira (o arrastra / Q-E para girar) · WASD / Flechas Mover · F / Click Disparar
        </div>
      )}

      {/* Bottom-left HP panel */}
      <div className="fixed bottom-5 left-5 w-52 rounded-lg border border-slate-700/70 bg-[#0d131c]/88 px-4 py-3">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-semibold tracking-wider text-slate-400">Salud</span>
          <span className="font-mono-tabular text-xl font-bold text-slate-100">{hp}</span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded bg-slate-800">
          <div
            className="h-full transition-all duration-100"
            style={{
              width: `${hpPct}%`,
              backgroundColor: hpPct > 50 ? '#22c55e' : hpPct > 25 ? '#eab308' : '#ef4444'
            }}
          />
        </div>
      </div>

      {/* Bottom-right Weapon & Ammo panel */}
      <div className="fixed right-5 bottom-5 min-w-56 rounded-lg border border-slate-700/70 bg-[#0d131c]/88 px-4 py-3 text-right">
        {ammoPickupText && (
          <div className="font-mono-tabular mb-1 text-[11px] font-semibold text-amber-300">
            {ammoPickupText}
          </div>
        )}
        <div className="text-xs font-semibold tracking-wider text-sky-400">{spec.name}</div>
        <div className="font-mono-tabular mt-0.5 text-3xl font-bold leading-none text-slate-100">
          {weaponState.mag}
          <span className="ml-1.5 text-base font-medium text-slate-400">
            / {weaponState.reserve}
          </span>
        </div>

        {localEntity?.reloading && (
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-slate-800">
            <div
              className="h-full bg-sky-400"
              style={{ width: `${Math.round(localEntity.reloadProgress * 100)}%` }}
            />
          </div>
        )}

        <div className="pointer-events-auto mt-2.5 flex justify-end gap-2 text-xs">
          <button
            type="button"
            onClick={() => onSwitchWeapon('rifle')}
            className={`rounded px-2 py-0.5 transition-colors whitespace-nowrap shrink-0 ${
              activeWeapon === 'rifle'
                ? 'bg-sky-500/20 font-semibold text-sky-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            [1] M41
          </button>
          <button
            type="button"
            onClick={() => onSwitchWeapon('pistol')}
            className={`rounded px-2 py-0.5 transition-colors whitespace-nowrap shrink-0 ${
              activeWeapon === 'pistol'
                ? 'bg-sky-500/20 font-semibold text-sky-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            [2] P9
          </button>
        </div>
      </div>

      {/* Scoreboard */}
      {scoreboardOpen && (
        <div className="fixed top-1/2 left-1/2 w-[min(560px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-slate-700/80 bg-[#0d131c]/95 p-5 shadow-2xl">
          <h2 className="font-display mb-3 text-lg font-bold tracking-wide text-sky-400">
            Marcador de Partida LAN
          </h2>
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2 pr-3 font-medium">Operador</th>
                <th className="py-2 px-2 font-medium">Puntos</th>
                <th className="py-2 px-2 font-medium">Bajas</th>
                <th className="py-2 px-2 font-medium">Asist.</th>
                <th className="py-2 px-2 font-medium">Muertes</th>
                <th className="py-2 px-2 font-medium">K/D</th>
                <th className="py-2 pl-2 text-right font-medium">Ping</th>
              </tr>
            </thead>
            <tbody className="font-mono-tabular">
              {sortedEntities.map((e) => {
                const kd = e.deaths === 0 ? e.kills.toFixed(1) : (e.kills / e.deaths).toFixed(2);
                const label = e.isBot
                  ? `${e.name} · Bot`
                  : e.id === localEntity?.id
                    ? `${e.name} · Tú`
                    : e.name;
                return (
                  <tr key={e.id} className="border-b border-slate-800/70 text-slate-200">
                    <td className="font-sans py-2 pr-3 font-medium">{label}</td>
                    <td className="py-2 px-2 font-semibold text-amber-300">{e.score}</td>
                    <td className="py-2 px-2">{e.kills}</td>
                    <td className="py-2 px-2 text-sky-300">{e.assists}</td>
                    <td className="py-2 px-2">{e.deaths}</td>
                    <td className="py-2 px-2">{kd}</td>
                    <td className="py-2 pl-2 text-right text-slate-400">
                      {e.isBot ? 'Local IA' : `${e.id === localEntity?.id ? pingMs : e.ping} ms`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Respawn overlay */}
      {localEntity && !localEntity.alive && (
        <div className="pointer-events-auto fixed inset-0 flex items-center justify-center bg-[#120608]/32">
          <div className="rounded-xl border border-red-500/40 bg-[#0d131c]/90 px-8 py-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-red-400">Operador Eliminado</h2>
            <p className="mt-1.5 text-sm text-slate-300">
              {lastKillerName ? `Eliminado por ${lastKillerName}` : 'Eliminado en combate'}
            </p>
            {localEntity.respawnTimer > 0 ? (
              <p className="font-mono-tabular mt-3 text-sm text-slate-400">
                Reaparición disponible en {localEntity.respawnTimer.toFixed(1)}s
              </p>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {localEntity.respawnTimer <= 0 && (
                <button
                  type="button"
                  onClick={onRespawnClick}
                  className="rounded-lg bg-sky-500 px-5 py-2 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 whitespace-nowrap shrink-0"
                >
                  Reaparecer Ahora
                </button>
              )}
              <button
                type="button"
                onClick={onOpenLobby}
                className="rounded-lg border border-slate-600 bg-slate-800/90 px-4 py-2 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                Ir al Menú
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
