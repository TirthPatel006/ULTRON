import { describe, expect, it, vi } from 'vitest';
import { AgentEngine } from './agent.js';

function makeEngine(approve = vi.fn(async () => false)) {
  const storage = { searchMemories: vi.fn(() => [{ id: 1, content: 'saved', kind: 'fact', createdAt: '', updatedAt: '' }]), createMemory: vi.fn((content: string) => ({ id: 1, content, kind: 'fact', createdAt: '', updatedAt: '' })) };
  const scheduler = { add: vi.fn((input: unknown) => ({ ...(input as {title:string;dueAt:string}), id: '00000000-0000-0000-0000-000000000001' })) };
  return { engine: new AgentEngine(storage, scheduler, approve), storage, scheduler, approve };
}
describe('agent tool policy', () => {
  it('executes validated read-only tools without approval', async () => {
    const { engine, approve } = makeEngine();
    expect(await engine.run([{ name: 'calculate', arguments: { operation: 'multiply', a: 6, b: 7 } }, { name: 'search_memory', arguments: { query: 'saved' } }])).toEqual([{ value: 42 }, [{ id: 1, content: 'saved', kind: 'fact', createdAt: '', updatedAt: '' }]]);
    expect(approve).not.toHaveBeenCalled();
  });
  it('denies a memory write before changing storage', async () => {
    const { engine, storage } = makeEngine();
    await expect(engine.run([{ name: 'save_memory', arguments: { content: 'private' } }])).rejects.toThrow('Permission denied');
    expect(storage.createMemory).not.toHaveBeenCalled();
    expect(engine.history()[0].status).toBe('denied');
  });
  it('rejects invalid arguments and excessive plans', async () => {
    const { engine } = makeEngine();
    await expect(engine.run([{ name: 'calculate', arguments: { operation: 'divide', a: 1, b: 0 } }])).rejects.toThrow('Division by zero');
    await expect(engine.run(Array.from({ length: 9 }, () => ({ name: 'current_time', arguments: {} })))).rejects.toThrow('1 to 8');
  });
  it('cancels before execution', async () => {
    const { engine, storage } = makeEngine();
    const controller = new AbortController(); controller.abort();
    await expect(engine.run([{ name: 'search_memory', arguments: { query: 'saved' } }], controller.signal)).rejects.toThrow('cancelled');
    expect(storage.searchMemories).not.toHaveBeenCalled();
  });
});

describe('agent MCP tools', () => {
  function makeMcpEngine() {
    const approve = vi.fn(async () => false);
    const gateway = {
      connectedServerIds: vi.fn(() => ['approved-server']),
      tools: vi.fn(async () => [{ name: 'lookup', description: 'Look up a value', inputSchema: { type: 'object', properties: { query: { type: 'string' } } } }]),
      call: vi.fn(async () => ({ content: [{ type: 'text', text: 'done' }] }))
    };
    const engine = new AgentEngine({ searchMemories: vi.fn(() => []), createMemory: vi.fn() } as never, { add: vi.fn() } as never, approve, undefined, gateway);
    return { engine, approve, gateway };
  }

  it('discovers only connected servers and delegates approved calls', async () => {
    const { engine, approve, gateway } = makeMcpEngine();
    expect(await engine.run([{ name: 'list_mcp_servers', arguments: {} }])).toEqual([[{ id: 'approved-server' }]]);
    const [tools] = await engine.run([{ name: 'list_mcp_tools', arguments: { serverId: 'approved-server' } }]);
    expect(tools).toEqual([{ name: 'lookup', description: 'Look up a value', inputSchema: JSON.stringify({ type: 'object', properties: { query: { type: 'string' } } }) }]);
    expect(await engine.run([{ name: 'call_mcp_tool', arguments: { serverId: 'approved-server', name: 'lookup', args: { query: 'value' } } }])).toEqual([JSON.stringify({ content: [{ type: 'text', text: 'done' }] })]);
    expect(gateway.call).toHaveBeenCalledWith('approved-server', 'lookup', { query: 'value' }, undefined);
    expect(approve).not.toHaveBeenCalled();
  });

  it('rejects disconnected targets and malformed arguments before invocation', async () => {
    const { engine, gateway } = makeMcpEngine();
    await expect(engine.run([{ name: 'call_mcp_tool', arguments: { serverId: 'other', name: 'lookup', args: {} } }])).rejects.toThrow('disconnected');
    await expect(engine.run([{ name: 'call_mcp_tool', arguments: { serverId: 'approved-server', name: 'lookup', args: 'bad' } }])).rejects.toThrow();
    expect(gateway.call).not.toHaveBeenCalled();
  });

  it('records denial from the per-tool MCP approval path', async () => {
    const { engine, gateway } = makeMcpEngine();
    gateway.call.mockRejectedValueOnce(new Error('MCP tool permission denied.'));
    await expect(engine.run([{ name: 'call_mcp_tool', arguments: { serverId: 'approved-server', name: 'lookup', args: {} } }])).rejects.toThrow('permission denied');
    expect(engine.history().at(-1)?.status).toBe('denied');
  });
});


