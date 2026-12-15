/** UTC date label, e.g. "2026-12-15". Everyone on Earth shares the same daily course. */
export function todayLabel(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** FNV-1a hash of a label into a uint32 seed. */
export function seedFromLabel(label: string): number {
  let h = 2166136261;
  for (let i = 0; i < label.length; i++) {
    h = Math.imul(h ^ label.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

export function randomSeed(): number {
  return (Math.random() * 4294967296) >>> 0;
}
