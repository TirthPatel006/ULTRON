import { afterEach, expect, test } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { McpConfigurationStore, serverConfig } from './mcp.js';

const directories: string[] = [];
afterEach(() => { for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true }); });
function temporaryPath() { const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-mcp-')); directories.push(directory); return path.join(directory, 'servers.enc'); }
const encrypt = (text: string) => Buffer.from(text).toString('base64');
const decrypt = (text: string) => Buffer.from(text, 'base64').toString();

test('persists approved server definitions without plaintext and reloads them', () => {
  const file = temporaryPath();
  const store = new McpConfigurationStore(file, encrypt, decrypt);
  expect(() => store.remember({ id: 'one', transport: 'http', url: 'https://example.com/mcp' }, false)).toThrow('approval');
  expect(fs.existsSync(file)).toBe(false);
  store.remember({ id: 'one', transport: 'http', url: 'https://example.com/mcp' }, true);
  expect(fs.readFileSync(file, 'utf8')).not.toContain('example.com');
  expect(new McpConfigurationStore(file, encrypt, decrypt).list()).toEqual([{ id: 'one', transport: 'http', url: 'https://example.com/mcp' }]);
  expect(store.forget('one')).toBe(true);
  expect(new McpConfigurationStore(file, encrypt, decrypt).list()).toEqual([]);
});

test('rejects credential-bearing URLs and relative command paths', () => {
  expect(() => serverConfig.parse({ id: 'bad', transport: 'http', url: 'https://example.com/mcp?key=secret' })).toThrow();
  expect(() => serverConfig.parse({ id: 'bad', transport: 'http', url: 'http://example.com/mcp' })).toThrow();
  expect(() => serverConfig.parse({ id: 'bad', transport: 'stdio', command: 'powershell.exe', args: [] })).toThrow();
  expect(serverConfig.parse({ id: 'local', transport: 'stdio', command: 'C:\\Tools\\server.exe', args: [] }).transport).toBe('stdio');
});
