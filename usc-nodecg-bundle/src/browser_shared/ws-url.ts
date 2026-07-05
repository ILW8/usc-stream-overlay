/**
 * True if `url` parses as an absolute URL with a `ws:` or `wss:` scheme.
 * Used to gate the tosu websocket URL before it is persisted/opened, since
 * `new WebSocket(url)` throws synchronously on malformed input.
 */
export function isValidWsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'ws:' || parsed.protocol === 'wss:';
  } catch {
    return false;
  }
}
