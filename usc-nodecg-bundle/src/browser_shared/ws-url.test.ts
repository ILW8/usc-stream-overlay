import { describe, expect, it } from 'vitest';
import { isValidWsUrl } from './ws-url';

describe('isValidWsUrl', () => {
  it('accepts a plain ws url', () => {
    expect(isValidWsUrl('ws://localhost:24050')).toBe(true);
  });

  it('accepts a ws url with a port and path', () => {
    expect(isValidWsUrl('ws://127.0.0.1:24050/websocket/v2')).toBe(true);
  });

  it('accepts a wss url', () => {
    expect(isValidWsUrl('wss://example.com:443/path')).toBe(true);
  });

  it('rejects an empty string', () => {
    expect(isValidWsUrl('')).toBe(false);
  });

  it('rejects a bare host:port with no ws scheme', () => {
    expect(isValidWsUrl('localhost:24050')).toBe(false);
  });

  it('rejects a non-ws protocol', () => {
    expect(isValidWsUrl('http://x')).toBe(false);
  });

  it('rejects garbage input', () => {
    expect(isValidWsUrl('not a url at all')).toBe(false);
  });
});
