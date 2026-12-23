/** A room code from a join link (/j/ABCDE for a race, so `base` is '/j'), or ''. */
export function codeFromUrl(base: string): string {
  const path = location.pathname;
  const m = /^\/([A-Za-z]{5})\/?$/.exec(path.slice(base.length));
  return m && path.toLowerCase().startsWith(base) ? m[1].toUpperCase() : '';
}
