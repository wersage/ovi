// A login link may only return to an editor page on this site.
export function editorReturnUrl(value: string | null | undefined): string {
  if (!value || !value.startsWith('/admin') || /[\\\x00-\x20\x7f]/.test(value)) return '/admin';
  try {
    const url = new URL(value, 'https://editor.local');
    if (
      url.origin !== 'https://editor.local' ||
      (url.pathname !== '/admin' && !url.pathname.startsWith('/admin/')) ||
      /^\/admin\/login(?:\/|$)/.test(url.pathname)
    ) return '/admin';
    return url.pathname + url.search + url.hash;
  } catch {
    return '/admin';
  }
}
