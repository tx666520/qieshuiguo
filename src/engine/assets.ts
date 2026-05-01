export function publicAssetUrl(path: string): string {
  if (/^(https?:|blob:|data:)/i.test(path)) {
    return path;
  }

  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  if (path.startsWith(normalizedBase)) {
    return path;
  }

  const cleanPath = path.replace(/^\/+/, '');
  const cleanBase = normalizedBase.replace(/^\/+/, '');
  if (cleanBase && cleanPath.startsWith(cleanBase)) {
    return `/${cleanPath}`;
  }

  return `${normalizedBase}${cleanPath}`;
}
