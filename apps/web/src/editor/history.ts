const MAX = 100;

/** Rückgängig/Wiederholen als Stapel von Feature-Schnappschüssen (JSON-Text). */
export class History {
  private past: string[] = [];
  private future: string[] = [];
  constructor(private current: string) {}

  /** Nach jeder abgeschlossenen Aktion mit dem neuen Stand aufrufen. */
  push(state: string) {
    if (state === this.current) return;
    this.past.push(this.current);
    if (this.past.length > MAX) this.past.shift();
    this.current = state;
    this.future = [];
  }
  undo(): string | null {
    const s = this.past.pop();
    if (s === undefined) return null;
    this.future.push(this.current);
    return (this.current = s);
  }
  redo(): string | null {
    const s = this.future.pop();
    if (s === undefined) return null;
    this.past.push(this.current);
    return (this.current = s);
  }
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }
}
