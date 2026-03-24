"use client";

import { useMemo } from "react";

interface ScoreGaugeProps {
  score: number;
  size?: number;
}

export function ScoreGauge({ score, size = 180 }: ScoreGaugeProps) {
  const { strokeColor, label, circumference, offset } = useMemo(() => {
    const r = (size - 20) / 2;
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, score));
    const pct = clamped / 100;

    let color: string;
    let lbl: string;
    if (clamped >= 70) {
      color = "#10b981";
      lbl = "Strong";
    } else if (clamped >= 50) {
      color = "#f59e0b";
      lbl = "Moderate";
    } else {
      color = "#ef4444";
      lbl = "Weak";
    }

    return {
      strokeColor: color,
      label: lbl,
      circumference: c,
      offset: c * (1 - pct),
    };
  }, [score, size]);

  const r = (size - 20) / 2;
  const center = size / 2;

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={size} height={size} className="-rotate-90">
        {/* Background track */}
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke="currentColor"
          className="text-muted/40"
          strokeWidth={10}
        />
        {/* Score arc */}
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      {/* Centered text overlay */}
      <div
        className="absolute flex flex-col items-center justify-center"
        style={{ width: size, height: size }}
      >
        <span className="text-4xl font-bold" style={{ color: strokeColor }}>
          {score}
        </span>
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}
