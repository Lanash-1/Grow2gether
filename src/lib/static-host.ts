// Getting the exported web app ready for a host that only serves files, such
// as GitHub Pages: no rewrites, and possibly under a path of its site.

/**
 * The pages given a file of their own, so that the host answers "found" for
 * them. Every other address is answered with the not-found page, which is
 * the same app and shows the right screen, but with a not-found status. That
 * is fine for people and wrong for the checks a store runs on these three.
 */
export const OWN_FILE_PAGES = ['privacy', 'delete-account', 'sign-in'] as const;

/** A base path as the build wants it: '' for the root, else '/name' with no slash at the end. */
export function normalizeBasePath(path: string | undefined): string {
  const trimmed = (path ?? '').trim().replace(/^\/+|\/+$/g, '');
  if (!trimmed) return '';
  if (!/^[A-Za-z0-9._~/-]+$/.test(trimmed)) throw new Error(`Not a usable base path: ${path}`);
  return `/${trimmed}`;
}

/**
 * Points the page's own links at the folder the app is served from. The
 * build already does this for the scripts it adds; this covers what the
 * page template links by hand (the manifest and icons).
 */
export function withBasePath(html: string, basePath: string): string {
  const base = normalizeBasePath(basePath);
  if (!base) return html;
  return html.replace(/\b(href|src)="\/(?!\/)([^"]*)"/g, (whole, attribute, rest) =>
    `/${rest}` === base || `/${rest}`.startsWith(`${base}/`)
      ? whole
      : `${attribute}="${base}/${rest}"`,
  );
}
