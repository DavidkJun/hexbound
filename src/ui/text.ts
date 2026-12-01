import strings from '../../data/text.json';

/** Text the player sees that isn't part of a content file. Never type it in code. */
export function t(key: keyof typeof strings): string {
  return strings[key];
}

/** Fills `{name}` slots in a text: `format('Deck ({count})', { count: 10 })`. */
export function format(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (slot, name: string) => String(values[name] ?? slot));
}
