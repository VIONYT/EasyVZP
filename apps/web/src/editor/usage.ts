// „Häufig verwendet“: Zähler je Nutzer im Browser (localStorage), kein Server nötig.
// shortcut: nur je Browser, nicht geräteübergreifend; bei Bedarf wie die Favoriten am Konto speichern.
const key = (userId: string) => `easyvzp.signUsage.${userId}`;

function read(userId: string): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(key(userId)) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

export function recordUse(userId: string, signId: string) {
  const counts = read(userId);
  counts[signId] = (counts[signId] ?? 0) + 1;
  try {
    localStorage.setItem(key(userId), JSON.stringify(counts));
  } catch {
    // Speicher voll/gesperrt (z. B. privates Fenster): Zählen ist entbehrlich
  }
}

/** Die `n` meistverwendeten Zeichen-Nummern, häufigste zuerst. */
export function topUsed(userId: string, n = 24): string[] {
  return Object.entries(read(userId))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([id]) => id);
}
