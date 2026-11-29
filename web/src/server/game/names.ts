/** Pure. "mica" -> "Mica", "  čierna mica " -> "Čierna mica". The rest of the name is kept as typed. */
export function formatCatName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, " ");
  return name.charAt(0).toLocaleUpperCase("sk") + name.slice(1);
}
