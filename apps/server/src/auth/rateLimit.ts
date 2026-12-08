/**
 * Gleitendes Zeitfenster: höchstens `max` Versuche je Schlüssel innerhalb `windowMs`.
 * shortcut: Speicher im Prozess; reicht für einen App-Container, bei mehreren Instanzen in die DB verlegen.
 */
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  /** Zählt einen Versuch; true, wenn er noch erlaubt ist. */
  hit(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) this.prune(now);
    return recent.length <= this.max;
  }

  reset(key: string) {
    this.hits.delete(key);
  }

  private prune(now: number) {
    for (const [k, v] of this.hits)
      if (v.every((t) => now - t >= this.windowMs)) this.hits.delete(k);
  }
}
