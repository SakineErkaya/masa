import { encode } from "uqr";

// A real, scannable QR as plain SVG, drawn on the server: one path, one square per dark module.
// Error correction M (15%) survives a scratched or slightly dirty table card.
export function QrCode({ value, className }: { value: string; className?: string }) {
  const { data, size } = encode(value, { ecc: "M", border: 2 });
  let path = "";
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} shapeRendering="crispEdges" role="img" aria-label={value}>
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="currentColor" />
    </svg>
  );
}
