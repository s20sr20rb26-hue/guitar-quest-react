// A slash is part of a genre name (e.g. R&B/フュージョン), never a list separator.
export const rootKey = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

export function parseRoots(value: string | string[]): string[] {
  const names = typeof value === 'string' ? value.split(/[|｜]/) : value;
  const unique = new Map<string, string>();
  for (const name of names) {
    const key = rootKey(name);
    if (key && !unique.has(key)) unique.set(key, name.trim().replace(/\s+/g, ' '));
  }
  return [...unique.values()];
}

export function addRoots(selected: string[], input: string, choices: string[]) {
  const labels = new Map(choices.map((name) => [rootKey(name), name]));
  const additions = parseRoots(input.replace(/[,，、]/g, '|'));
  return parseRoots([...selected, ...additions.map((name) => labels.get(rootKey(name)) ?? name)]);
}

export function matchesRoots(roots: string[], selected: string[]) {
  return !selected.length || roots.some((root) => selected.some((name) => rootKey(name) === rootKey(root)));
}
