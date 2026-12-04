/**
 * Vite's `?raw` import: the phone page is ONE self-contained HTML file with no
 * build step of its own, so it is inlined into the main bundle at build time
 * rather than read from disk at runtime — the packaged app ships `out/` only, and
 * a path that worked in dev would be an empty string inside the asar.
 */
declare module '*.html?raw' {
  const html: string
  export default html
}
