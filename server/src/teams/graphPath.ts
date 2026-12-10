// nextLink is absolute. Keep only a Graph path on graph.microsoft.com.
export function graphPathFromNextLink(link: string | undefined): string | null {
  if (!link) {
    return null;
  }
  try {
    const url = new URL(link);
    if (url.hostname !== 'graph.microsoft.com') {
      return null;
    }
    const path = url.pathname.replace(/^\/v1\.0/, '') || '/';
    return `${path}${url.search}`;
  } catch {
    return null;
  }
}
