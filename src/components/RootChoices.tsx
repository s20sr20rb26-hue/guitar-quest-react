import { Check } from 'lucide-react';
import { parseRoots, rootKey } from '@/lib/roots';

export function RootChoices({
  choices, selected, onChange, hint, max,
}: {
  choices: string[];
  selected: string[];
  onChange: (names: string[]) => void;
  hint: string;
  max?: number;
}) {
  const keys = new Set(selected.map(rootKey));
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm">
        ルーツ <span className="muted text-xs">{hint}</span>
      </legend>
      <div className="chips root-choices">
        {parseRoots([...choices, ...selected]).map((name) => {
          const key = rootKey(name);
          const active = keys.has(key);
          return (
            <button
              key={key}
              type="button"
              className="chip"
              disabled={!active && max != null && selected.length>=max}
              aria-pressed={active}
              onClick={() => onChange(active ? selected.filter((v) => rootKey(v) !== key) : [...selected, name])}
            >
              {active && <Check size={12} aria-hidden className="shrink-0" />}
              {name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
