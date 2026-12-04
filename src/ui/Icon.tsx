/** The game-icons.net SVGs in assets/icons/, by file name without `.svg` (`loc-elite`). */
const files = import.meta.glob<string>('../../assets/icons/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const paths = new Map(
  Object.entries(files).map(([path, svg]) => [
    path.slice(path.lastIndexOf('/') + 1, -'.svg'.length),
    svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, ''),
  ]),
);

/** Whether assets/icons has this icon, for content that may not have one yet. */
export function hasIcon(name: string): boolean {
  return paths.has(name);
}

/**
 * One icon, tinted with `color` (a CSS colour, usually a token variable). Works inside HTML and
 * inside the hex grid's SVG. `x` and `y` place it inside an SVG.
 */
export function Icon({
  name,
  size,
  color = 'currentColor',
  x,
  y,
}: {
  name: string;
  size: number;
  color?: string;
  x?: number;
  y?: number;
}) {
  const inner = paths.get(name);
  if (inner === undefined) throw new Error(`no icon "${name}" in assets/icons`);
  return (
    <svg
      class="icon"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      {...(x === undefined ? {} : { x })}
      {...(y === undefined ? {} : { y })}
      fill={color}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: inner }}
    />
  );
}
