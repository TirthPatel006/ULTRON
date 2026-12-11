import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';

export const serverConfig = z.discriminatedUnion('transport', [
  z.object({ id: z.string().min(1).max(100), transport: z.literal('stdio'), command: z.string().min(1).refine(value => path.win32.isAbsolute(value) || path.posix.isAbsolute(value), 'Use an absolute command path.'), args: z.array(z.string().max(2000)).max(30).default([]) }),
  z.object({ id: z.string().min(1).max(100), transport: z.literal('http'), url: z.url().refine(value => {
    const url = new URL(value);
    return (url.protocol === 'https:' || (url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) && !url.username && !url.password && !url.search && !url.hash;
  }, 'Use HTTPS or loopback HTTP without credentials in the URL.') }),
]);
export type ServerConfig = z.infer<typeof serverConfig>;
export type ToolApproval = (serverId: string, toolName: string, args: Record<string, unknown>) => Promise<boolean>;

/** Stores approved server definitions encrypted at rest. Reconnection still requires approval. */
export class McpConfigurationStore {
  private configs = new Map<string, ServerConfig>();
  constructor(private readonly filePath: string, private readonly encrypt: (data: string) => string, private readonly decrypt: (data: string) => string) {
    try {
      const encrypted = fs.readFileSync(filePath, 'utf8');
      const entries = z.array(serverConfig).parse(JSON.parse(decrypt(encrypted)));
      for (const entry of entries) this.configs.set(entry.id, entry);
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw new Error('Unable to load encrypted MCP configuration', { cause: error });
    }
  }
  list(): ServerConfig[] { return [...this.configs.values()].map(config => ({ ...config, ...(config.transport === 'stdio' ? { args: [...config.args] } : {}) })); }
  remember(value: unknown, userApproved: boolean): ServerConfig {
    if (!userApproved) throw new Error('MCP server configuration requires user approval.');
    const config = serverConfig.parse(value);
    this.configs.set(config.id, config);
    this.persist();
    return config;
  }
  forget(id: string): boolean {
    if (!this.configs.delete(id)) return false;
    this.persist();
    return true;
  }
  private persist(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, this.encrypt(JSON.stringify([...this.configs.values()])), { mode: 0o600 });
    fs.renameSync(temporary, this.filePath);
  }
}

/** An MCP server is connected only after explicit user authorization. */
export class McpConnections {
  private clients = new Map<string, Client>();
  constructor(private readonly approveTool: ToolApproval, private readonly store?: McpConfigurationStore) {}

  connectedServerIds(): string[] { return [...this.clients.keys()]; }
  saved(): Array<ServerConfig & { connected: boolean }> { return (this.store?.list() ?? []).map(config => ({ ...config, connected: this.clients.has(config.id) })); }
  forget(id: string): boolean { if (this.clients.has(id)) throw new Error('Disconnect the server before forgetting it.'); return this.store?.forget(id) ?? false; }

  async connect(value: unknown, userApproved: boolean): Promise<void> {
    if (!userApproved) throw new Error('MCP connection requires user approval.');
    const config = serverConfig.parse(value);
    if (this.clients.has(config.id)) throw new Error('Server is already connected.');
    const client = new Client({ name: 'ultron', version: '1.0.0' });
    const transport = config.transport === 'stdio'
      ? new StdioClientTransport({ command: config.command, args: config.args })
      : new StreamableHTTPClientTransport(new URL(config.url));
    try { await client.connect(transport); this.store?.remember(config, userApproved); this.clients.set(config.id, client); }
    catch (error) { await client.close(); throw error; }
  }

  async tools(serverId: string) {
    const client = this.clients.get(serverId);
    if (!client) throw new Error('MCP server is disconnected.');
    return (await client.listTools()).tools;
  }

  async call(serverId: string, name: string, args: Record<string, unknown>, signal?: AbortSignal) {
    if (signal?.aborted) throw new Error('MCP tool cancelled.');
    const client = this.clients.get(serverId);
    if (!client) throw new Error('MCP server is disconnected.');
    const discovered = await this.tools(serverId);
    if (!discovered.some(tool => tool.name === name)) throw new Error('Unknown MCP tool.');
    if (signal?.aborted) throw new Error('MCP tool cancelled.');
    if (!await this.approveTool(serverId, name, args)) throw new Error('MCP tool permission denied.');
    if (signal?.aborted) throw new Error('MCP tool cancelled.');
    return client.callTool({ name, arguments: args }, undefined, { timeout: 30_000 });
  }

  async disconnect(serverId: string): Promise<void> {
    const client = this.clients.get(serverId);
    if (!client) return;
    this.clients.delete(serverId);
    await client.close();
  }

  async close(): Promise<void> { await Promise.all([...this.clients.keys()].map(id => this.disconnect(id))); }
}
