import { scoreColor } from "@/lib/format";

export function ScoreRing({
  score,
  size = 64,
  unit,
  label,
}: {
  score: number;
  size?: number;
  unit?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const color = scoreColor(clamped);
  const thickness = size >= 80 ? 9 : size >= 56 ? 7 : 6;

  return (
    <div
      className="score-ring"
      role="img"
      aria-label={`${label ?? "Score"}: ${clamped} out of 100`}
      style={{
        width: size,
        height: size,
        background: `conic-gradient(${color} ${clamped * 3.6}deg, #e9eff7 0deg)`,
      }}
    >
      <div
        className="score-ring-inner"
        style={{ width: size - thickness, height: size - thickness }}
      >
        <span
          className="score-ring-value"
          style={{ fontSize: Math.round(size * 0.33), color }}
        >
          {clamped}
        </span>
        {unit && size >= 76 ? (
          <span className="score-ring-unit">{unit}</span>
        ) : null}
      </div>
    </div>
  );
}
