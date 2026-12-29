import { useEffect, useState } from 'react';

/**
 * Selectable AI models for the composer model menu.
 *
 * The catalogue mirrors the Accio Work model picker: an automatic "Auto"
 * recommendation, three capability tiers and the Qwen family, each with its
 * usage multiplier. `Auto` is the default.
 */
export type ModelId =
  | 'Auto'
  | 'Standard'
  | 'Professional'
  | 'Ultimate'
  | 'Qwen 4 Max'
  | 'Qwen 3.8 27B'
  | 'Qwen 4 Max Pro'
  | 'OpenRouter Free';

export interface ModelOption {
  id: ModelId;
  /** Visible row name (defaults to id). */
  label: string;
  /** Usage multiplier shown on the right of the row. */
  multiplier: string;
  /** Original multiplier, struck through when a limited-time discount applies. */
  strike?: string;
  /** Small tag rendered next to the label. */
  badge?: string;
  /** Secondary note, e.g. "Limited-time 90%". */
  note?: string;
  /** One-line description. */
  hint?: string;
}

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'Auto',
    label: 'Auto',
    multiplier: '',
    badge: 'Smart',
    hint: 'Automatically selects the best model for your request',
  },
  { id: 'Standard', label: 'Standard', multiplier: '×0.13' },
  { id: 'Professional', label: 'Professional', multiplier: '×1' },
  { id: 'Ultimate', label: 'Ultimate', multiplier: '×2.8' },
  { id: 'Qwen 4 Max', label: 'Qwen 4 Max', multiplier: '×0.37' },
  {
    id: 'Qwen 3.8 27B',
    label: 'Qwen 3.8 27B',
    multiplier: '×0.013',
    strike: '×0.13',
    note: 'Limited-time 90%',
  },
  { id: 'Qwen 4 Max Pro', label: 'Qwen 4 Max', multiplier: '×0.4', badge: 'Pro' },
  {
    id: 'OpenRouter Free',
    label: 'OpenRouter Free',
    multiplier: 'free',
    hint: 'Rotates across free OpenRouter models when one hits its limit',
  },
];

export const DEFAULT_MODEL: ModelId = 'Auto';

export function isModelId(value: unknown): value is ModelId {
  return typeof value === 'string' && MODEL_OPTIONS.some((m) => m.id === value);
}

/** Legacy ids from the earlier picker map onto the closest current entry. */
const LEGACY_MODEL_IDS: Record<string, ModelId> = {
  Gemini: 'Standard',
  'GPT-4o': 'Professional',
  Claude: 'Ultimate',
  Qwen: 'Qwen 4 Max',
};

export function normalizeModel(value: unknown): ModelId {
  if (isModelId(value)) return value;
  if (typeof value === 'string' && LEGACY_MODEL_IDS[value]) return LEGACY_MODEL_IDS[value];
  return DEFAULT_MODEL;
}

export function modelOption(id: ModelId): ModelOption {
  return MODEL_OPTIONS.find((option) => option.id === id) ?? MODEL_OPTIONS[0];
}

export type ModelAvailability = Partial<Record<ModelId, boolean>>;

let cachedAvailability: ModelAvailability | null = null;
let inflight: Promise<ModelAvailability | null> | null = null;

async function fetchAvailability(): Promise<ModelAvailability | null> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const res = await fetch('/api/models');
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || !Array.isArray(data.models)) return null;
      const next: ModelAvailability = {};
      for (const item of data.models) {
        const id: unknown = item?.id;
        if (isModelId(id)) next[id] = Boolean(item?.available);
      }
      cachedAvailability = next;
      return next;
    } catch {
      return null;
    }
  })();
  return inflight;
}

/**
 * Which models the backend can actually call right now (from GET /api/models).
 * Returns null until the first response arrives or when the endpoint is absent.
 */
export function useModelAvailability(): ModelAvailability | null {
  const [availability, setAvailability] = useState<ModelAvailability | null>(cachedAvailability);
  useEffect(() => {
    let alive = true;
    fetchAvailability().then((next) => {
      if (alive && next) setAvailability(next);
    });
    return () => {
      alive = false;
    };
  }, []);
  return availability;
}
