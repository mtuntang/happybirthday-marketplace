/** The castle at the end of the map, drawn on a 40 x 30 pixel grid in the engine's palette. Decorative. */
type Px = readonly [x: number, y: number, w: number, h: number, fill: string];

const INK = "var(--ink)";
// A filled block with the engine's 1-pixel plum outline around it.
const box = (x: number, y: number, w: number, h: number, fill: string): Px[] => [
  [x - 1, y - 1, w + 2, h + 2, INK],
  [x, y, w, h, fill],
];

const PIXELS: Px[] = [
  [0, 26, 40, 1, INK],
  [0, 27, 40, 3, "var(--mint)"],
  // towers, their battlements and the shade on their right sides
  ...box(3, 5, 2, 3, "var(--cream)"), ...box(6, 5, 3, 3, "var(--cream)"), ...box(10, 5, 2, 3, "var(--cream)"),
  ...box(28, 5, 2, 3, "var(--cream)"), ...box(31, 5, 3, 3, "var(--cream)"), ...box(35, 5, 2, 3, "var(--cream)"),
  ...box(3, 8, 9, 18, "var(--cream)"), ...box(28, 8, 9, 18, "var(--cream)"),
  [10, 8, 2, 18, "var(--lavender)"], [35, 8, 2, 18, "var(--lavender)"],
  // the wall between them
  ...box(13, 10, 2, 3, "var(--cream)"), ...box(17, 10, 2, 3, "var(--cream)"), ...box(21, 10, 2, 3, "var(--cream)"), ...box(25, 10, 2, 3, "var(--cream)"),
  ...box(12, 13, 16, 13, "var(--cream)"),
  [12, 13, 16, 1, "#fff"],
  // lit windows
  ...box(6, 12, 3, 4, "var(--butter)"), ...box(31, 12, 3, 4, "var(--butter)"), ...box(15, 15, 2, 2, "var(--butter)"), ...box(23, 15, 2, 2, "var(--butter)"),
  // the gate, stepped at the top, with its portcullis
  [18, 18, 4, 1, INK], [17, 19, 6, 7, INK],
  [18, 20, 1, 6, "var(--lilac)"], [21, 20, 1, 6, "var(--lilac)"], [17, 22, 6, 1, "var(--lilac)"],
  // flags
  [7, 0, 1, 5, INK], ...box(8, 1, 4, 2, "var(--rose)"),
  [32, 0, 1, 5, INK], ...box(33, 1, 4, 2, "var(--rose)"),
];

export function Castle() {
  return (
    <svg className="castle" viewBox="0 0 40 30" shapeRendering="crispEdges" aria-hidden focusable="false">
      {PIXELS.map(([x, y, w, h, fill], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />
      ))}
    </svg>
  );
}
