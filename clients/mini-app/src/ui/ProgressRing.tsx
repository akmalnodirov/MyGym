interface ProgressRingProps {
  fraction: number;
  size: number;
  stroke: number;
  label: string;
}

export function ProgressRing({ fraction, size, stroke, label }: ProgressRingProps) {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const centre = size / 2;

  return (
    <svg className="progress-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <circle className="progress-ring__track" cx={centre} cy={centre} r={radius} strokeWidth={stroke} fill="none" />
      <circle
        className="progress-ring__arc"
        data-ring-arc=""
        cx={centre}
        cy={centre}
        r={radius}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - clamped)}
        // Start at twelve o'clock rather than SVG's three o'clock.
        transform={`rotate(-90 ${centre} ${centre})`}
      />
    </svg>
  );
}
