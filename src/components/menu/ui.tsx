import React from 'react';
import { ArrowLeft } from 'lucide-react';
import type { BotDifficulty } from '../../../shared/types.ts';

export const inputCls =
  'rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500 focus-visible:ring-2 focus-visible:ring-sky-500/50 select-text';
export const primaryBtn =
  'flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:opacity-60 whitespace-nowrap';
export const secondaryBtn =
  'flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:opacity-60 whitespace-nowrap';

export const BackButton: React.FC<{ onClick: () => void; title: string }> = ({ onClick, title }) => (
  <div className="flex items-center gap-3">
    <button type="button" onClick={onClick} className={`${secondaryBtn} !px-3 !py-1.5 text-xs`}>
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Volver
    </button>
    <h2 className="font-display text-lg font-bold text-slate-100">{title}</h2>
  </div>
);

const LABELS: Record<BotDifficulty, string> = { easy: 'Fácil', normal: 'Normal', hard: 'Difícil' };

export const DifficultyPicker: React.FC<{
  value: BotDifficulty;
  onChange: (v: BotDifficulty) => void;
  label?: string;
}> = ({ value, onChange, label = 'Dificultad de bots' }) => (
  <fieldset className="flex flex-col gap-1.5">
    <legend className="mb-1.5 text-xs font-medium text-slate-400">{label}</legend>
    <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
      {(Object.keys(LABELS) as BotDifficulty[]).map((d) => (
        <button
          key={d}
          type="button"
          aria-pressed={value === d}
          onClick={() => onChange(d)}
          className={`rounded-md py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-300 ${
            value === d ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {LABELS[d]}
        </button>
      ))}
    </div>
  </fieldset>
);

export const RangeField: React.FC<{
  id: string;
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (v: number) => void;
}> = ({ id, label, min, max, value, onChange }) => (
  <div className="flex flex-col gap-1.5">
    <label htmlFor={id} className="flex justify-between text-xs font-medium text-slate-400">
      <span>{label}</span>
      <span className="font-mono-tabular text-slate-200">{value}</span>
    </label>
    <input
      id={id}
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="accent-sky-500"
    />
  </div>
);
