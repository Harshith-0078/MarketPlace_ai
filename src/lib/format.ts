export function formatINRFull(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}₹${Math.round(Math.abs(value)).toLocaleString("en-IN")}`;
}

/** Compact Indian formatting: ₹45,000 · ₹5.4L · ₹1.2Cr. */
export function formatINR(value: number): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 10_000_000) {
    return `${sign}₹${trim(abs / 10_000_000)}Cr`;
  }
  if (abs >= 100_000) {
    return `${sign}₹${trim(abs / 100_000)}L`;
  }
  return `${sign}₹${Math.round(abs).toLocaleString("en-IN")}`;
}

function trim(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatNumber(value: number, decimals = 0): string {
  return value.toLocaleString("en-IN", {
    maximumFractionDigits: decimals,
    minimumFractionDigits: 0,
  });
}

export function formatPercent(fraction: number, decimals = 0): string {
  return `${(fraction * 100).toFixed(decimals)}%`;
}

export function formatRating(score: number): string {
  return String(Math.round(score));
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : (plural ?? `${singular}s`);
}

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export function verdictColor(verdict: "strong" | "moderate" | "weak"): {
  text: string;
  bg: string;
  border: string;
  solid: string;
} {
  if (verdict === "strong") {
    return {
      text: "#0F6B3D",
      bg: "#E8F6EE",
      border: "#B7E2C8",
      solid: "#178A50",
    };
  }
  if (verdict === "moderate") {
    return {
      text: "#A1500E",
      bg: "#FFF1E3",
      border: "#F6D2AE",
      solid: "#E07A1F",
    };
  }
  return {
    text: "#A62B2B",
    bg: "#FDEDED",
    border: "#F3C4C4",
    solid: "#C93B3B",
  };
}

export function scoreColor(score: number): string {
  if (score >= 70) return "#178A50";
  if (score >= 55) return "#E07A1F";
  return "#C93B3B";
}
