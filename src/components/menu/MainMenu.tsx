import React from 'react';
import { Globe, Monitor, Network, Swords } from 'lucide-react';
import type { QualityPreset } from '../../engine/Renderer.ts';

export type Screen = 'main' | 'practice' | 'lan' | 'online';

interface MainMenuProps {
  onNavigate: (s: Screen) => void;
  nickname: string;
  setNickname: (v: string) => void;
  sensitivity: number;
  setSensitivity: (v: number) => void;
  quality: QualityPreset;
  setQuality: (v: QualityPreset) => void;
}

const CARDS: { screen: Screen; title: string; desc: string; Icon: typeof Swords }[] = [
  { screen: 'practice', title: 'Práctica', desc: 'Juega contra bots, sin servidor.', Icon: Swords },
  { screen: 'lan', title: 'LAN', desc: 'Únete o crea una partida en tu red local.', Icon: Network },
  { screen: 'online', title: 'Online', desc: 'Salas públicas, privadas y por código.', Icon: Globe }
];

export const MainMenu: React.FC<MainMenuProps> = ({
  onNavigate,
  nickname,
  setNickname,
  sensitivity,
  setSensitivity,
  quality,
  setQuality
}) => (
  <>
    <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
      {CARDS.map(({ screen, title, desc, Icon }) => (
        <button
          key={screen}
          type="button"
          onClick={() => onNavigate(screen)}
          className="flex flex-col items-start gap-2 rounded-xl border border-slate-700 bg-slate-900/70 p-4 text-left transition-colors hover:border-sky-500/60 hover:bg-slate-800/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
        >
          <Icon className="h-6 w-6 text-sky-400" aria-hidden="true" />
          <span className="font-display text-lg font-bold text-slate-100">{title}</span>
          <span className="text-xs text-slate-400">{desc}</span>
        </button>
      ))}
    </div>

    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <label htmlFor="nickname-input" className="text-xs font-medium text-slate-400">
          Apodo del operador
        </label>
        <input
          id="nickname-input"
          type="text"
          maxLength={18}
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500 focus-visible:ring-2 focus-visible:ring-sky-500/50 select-text"
        />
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

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-400">
          <Monitor className="h-3.5 w-3.5" aria-hidden="true" /> Calidad Gráfica
        </legend>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
          {(['low', 'medium', 'high'] as QualityPreset[]).map((q) => (
            <button
              key={q}
              type="button"
              aria-pressed={quality === q}
              onClick={() => setQuality(q)}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-300 ${
                quality === q ? 'bg-slate-700 text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {q === 'low' ? 'Baja' : q === 'medium' ? 'Media' : 'Alta'}
            </button>
          ))}
        </div>
      </fieldset>
    </div>

    <div className="mt-4 border-t border-slate-800 pt-3 text-xs leading-relaxed text-slate-400">
      <strong className="text-slate-300">Controles:</strong> WASD Mover · Shift Esprintar · C/Ctrl
      Agacharse · Espacio Saltar · Click Izq Disparar · Click Der Apuntar (ADS) · R Recargar · 1/2
      Cambiar Arma · Tab Marcador · Esc Menú
    </div>
  </>
);
