import { passPattern } from '~/content/qr';

const path = passPattern.flatMap((row, y) => [...row].map((cell, x) => (cell === '#' ? `M${x} ${y}h.93v.93h-.93z` : ''))).join('');

/** The QR-style pattern on the passes in the app mock-ups. */
export function PassQr({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 13 13" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#0F1B3D" d={path} />
    </svg>
  );
}
