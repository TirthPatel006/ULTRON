import { z } from 'zod';
import type { Storage } from './storage.js';
import type { ReminderScheduler } from './scheduler.js';
import { automationSchemas, automationReadOnlyTools, type AutomationTool, type DesktopAutomation } from './automation.js';
import type { WindowsAppDiscovery } from './apps.js';
import { osSchemas, osReadOnlyTools, type OsToolName, type WindowsControlService } from './windows-control.js';
import { generateDocumentFile } from './document-gen.js';

const timeInput = z.object({ timeZone: z.string().min(1).max(100).optional() }).strict();
const calculateInput = z.object({ operation: z.enum(['add', 'subtract', 'multiply', 'divide']), a: z.number().finite(), b: z.number().finite() }).strict();
const searchInput = z.object({ query: z.string().trim().min(1).max(200) }).strict();
const saveInput = z.object({ content: z.string().trim().min(1).max(10000) }).strict();
const reminderInput = z.object({ title: z.string().trim().min(1).max(200), dueAt: z.string().datetime({ offset: true }), repeatMinutes: z.number().int().min(1).max(525600).optional() }).strict();
const mcpServerInput = z.object({ serverId: z.string().trim().min(1).max(100) }).strict();
const mcpCallInput = mcpServerInput.extend({ name: z.string().trim().min(1).max(200), args: z.record(z.string(), z.unknown()).refine(value => JSON.stringify(value).length <= 12000, 'MCP arguments are too large.') });
const discoverAppsInput = z.object({ refresh: z.boolean().optional() }).strict();
const searchAppsInput = z.object({ query: z.string().trim().min(1).max(200) }).strict();
const launchAppInput = z.object({ appId: z.string().trim().min(1).max(200).optional(), query: z.string().trim().min(1).max(200).optional() }).strict().refine(v => Boolean(v.appId || v.query), 'Provide appId or query.');
const inspectScreenInput = z.object({ question: z.string().trim().min(1).max(1000), highlightTarget: z.boolean().optional() }).strict();
const longFormInput = z.object({ prompt: z.string().trim().min(1).max(8000), kind: z.enum(['essay', 'program', 'report', 'explanation']).optional() }).strict();
const directWriteInput = z.object({
  targetApp: z.string().trim().min(1).max(120),
  prompt: z.string().trim().min(1).max(8000),
  mode: z.enum(['live_streaming', 'natural_typing', 'fast_writing', 'complete_paste']).optional(),
  kind: z.enum(['essay', 'program', 'report', 'letter', 'documentation']).optional()
}).strict();
const documentInput = z.object({
  format: z.enum(['pdf', 'docx', 'xlsx', 'pptx']),
  outputPath: z.string().trim().min(1).max(1024),
  title: z.string().trim().min(1).max(240),
  subtitle: z.string().max(400).optional(),
  sections: z.array(z.object({
    heading: z.string().max(240).optional(),
    body: z.string().max(40000).optional(),
    bullets: z.array(z.string().max(500)).max(60).optional(),
    rows: z.array(z.array(z.string().max(500)).max(24)).max(200).optional()
  })).min(1).max(40)
}).strict();

export const toolSchemas = {
  current_time: timeInput,
  calculate: calculateInput,
  search_memory: searchInput,
  save_memory: saveInput,
  create_reminder: reminderInput,
  list_mcp_servers: z.object({}).strict(),
  list_mcp_tools: mcpServerInput,
  call_mcp_tool: mcpCallInput,
  discover_applications: discoverAppsInput,
  search_applications: searchAppsInput,
  launch_application: launchAppInput,
  inspect_current_screen: inspectScreenInput,
  generate_long_form_content: longFormInput,
  direct_write_to_app: directWriteInput,
  generate_document: documentInput,
  get_display_information: z.object({}).strict(),
  start_screen_sharing: z.object({}).strict(),
  stop_screen_sharing: z.object({}).strict(),
  clear_screen_annotations: z.object({}).strict(),
  ...automationSchemas,
  ...osSchemas
};
export type ToolName = keyof typeof toolSchemas;
export type ToolCall = { name: ToolName; arguments: unknown };
export type ToolEvent = { name: ToolName; status: 'completed' | 'denied' | 'error'; at: string; detail: string };
export type Approval = (call: ToolCall) => Promise<boolean>;
export type McpAgentGateway = {
  connectedServerIds(): string[];
  tools(serverId: string): Promise<Array<{ name: string; description?: string; inputSchema?: unknown }>>;
  call(serverId: string, name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<unknown>;
};

export type ScreenInspectorGateway = (question: string, highlightTarget: boolean, signal?: AbortSignal) => Promise<unknown>;
export type ScreenControlGateway = {
  displayInfo(): unknown;
  startSharing(): Promise<unknown>;
  stopSharing(): unknown;
  clearAnnotations(): void;
};

export type LongFormGateway = (prompt: string, kind?: 'essay' | 'program' | 'report' | 'explanation', signal?: AbortSignal) => Promise<unknown>;

/** Executes only registered tools. A model's plan is untrusted input. */
export class AgentEngine {
  private readonly events: ToolEvent[] = [];
  private active = false;
  constructor(private readonly storage: Pick<Storage, 'searchMemories' | 'createMemory'>,
    private readonly scheduler: Pick<ReminderScheduler, 'add'>,
    private readonly approve: Approval,
    private readonly desktop?: DesktopAutomation,
    private readonly mcp?: McpAgentGateway,
    private readonly appDiscovery?: WindowsAppDiscovery,
    private readonly openAppPath: (target: string) => Promise<string> = async () => 'App launcher unavailable.',
    private readonly inspectScreen?: ScreenInspectorGateway,
    private readonly screenControl?: ScreenControlGateway,
    private readonly onProgress?: (message: string) => void,
    private readonly runLongForm?: LongFormGateway,
    private readonly runDirectWrite?: (input: { targetApp: string; prompt: string; mode?: string; kind?: string }, signal?: AbortSignal) => Promise<unknown>,
    private readonly windowsControl?: WindowsControlService,
    private readonly openExternalUri: (target: string) => Promise<void> = async () => {}) {}

  history(): ToolEvent[] { return this.events.map(event => ({ ...event })); }

  async run(calls: ToolCall[], signal?: AbortSignal): Promise<unknown[]> {
    if (this.active) throw new Error('An agent task is already running.');
    if (calls.length < 1 || calls.length > 8) throw new Error('Task plan must contain 1 to 8 tool calls.');
    this.active = true;
    const results: unknown[] = [];
    try {
      for (const call of calls) {
        if (signal?.aborted) throw new Error('Agent task cancelled.');
        try {
          const result = await this.execute(call, signal);
          results.push(result);
          this.record(call.name, 'completed', 'Tool completed');
        } catch (error) {
          this.record(call.name, error instanceof Error && /permission denied/i.test(error.message) ? 'denied' : 'error', error instanceof Error ? error.message : String(error));
          throw error;
        }
      }
      return results;
    } finally { this.active = false; }
  }

  private async execute(call: ToolCall, signal?: AbortSignal): Promise<unknown> {
    if (!Object.hasOwn(toolSchemas, call.name)) throw new Error('Unknown tool.');
    if (call.name.startsWith('desktop_')) {
      if (!this.desktop) throw new Error('Desktop automation is unavailable.');
      const validated = (automationSchemas[call.name as AutomationTool] as z.ZodType<unknown>).parse(call.arguments);
      if (!automationReadOnlyTools.has(call.name as AutomationTool)) await this.requireApproval(call, signal);
      return this.desktop.execute(call.name as AutomationTool, validated, signal);
    }
    switch (call.name) {
      case 'list_mcp_servers': {
        toolSchemas.list_mcp_servers.parse(call.arguments);
        if (!this.mcp) throw new Error('MCP integration is unavailable.');
        return this.mcp.connectedServerIds().map(id => ({ id }));
      }
      case 'list_mcp_tools': {
        const { serverId } = mcpServerInput.parse(call.arguments);
        if (!this.mcp) throw new Error('MCP integration is unavailable.');
        if (!this.mcp.connectedServerIds().includes(serverId)) throw new Error('MCP server is disconnected.');
        const tools = await this.mcp.tools(serverId);
        if (signal?.aborted) throw new Error('Agent task cancelled.');
        return tools.slice(0, 40).map(tool => ({ name: tool.name.slice(0, 200), description: tool.description?.slice(0, 400), inputSchema: JSON.stringify(tool.inputSchema ?? {}).slice(0, 4000) }));
      }
      case 'call_mcp_tool': {
        const { serverId, name, args } = mcpCallInput.parse(call.arguments);
        if (!this.mcp) throw new Error('MCP integration is unavailable.');
        if (!this.mcp.connectedServerIds().includes(serverId)) throw new Error('MCP server is disconnected.');
        const result = await this.mcp.call(serverId, name, args, signal);
        if (signal?.aborted) throw new Error('Agent task cancelled.');
        return JSON.stringify(result).slice(0, 12000);
      }
      case 'current_time': {
        const args = timeInput.parse(call.arguments);
        const timeZone = args.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
        return { iso: new Date().toISOString(), local: new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeStyle: 'long', timeZone }).format(new Date()), timeZone };
      }
      case 'calculate': {
        const { operation, a, b } = calculateInput.parse(call.arguments);
        if (operation === 'divide' && b === 0) throw new Error('Division by zero.');
        const value = operation === 'add' ? a + b : operation === 'subtract' ? a - b : operation === 'multiply' ? a * b : a / b;
        if (!Number.isFinite(value)) throw new Error('Calculation overflow.');
        return { value };
      }
      case 'search_memory': return this.storage.searchMemories(searchInput.parse(call.arguments).query);
      case 'save_memory': {
        const args = saveInput.parse(call.arguments);
        await this.requireApproval(call, signal);
        return this.storage.createMemory(args.content);
      }
      case 'create_reminder': {
        const args = reminderInput.parse(call.arguments);
        await this.requireApproval(call, signal);
        return this.scheduler.add(args);
      }
      case 'discover_applications': {
        const { refresh } = discoverAppsInput.parse(call.arguments);
        if (!this.appDiscovery) throw new Error('Application discovery is unavailable.');
        const apps = await this.appDiscovery.list(Boolean(refresh));
        return apps.slice(0, 120).map(a => ({ id: a.id, name: a.name, source: a.source }));
      }
      case 'search_applications': {
        const { query } = searchAppsInput.parse(call.arguments);
        if (!this.appDiscovery) throw new Error('Application discovery is unavailable.');
        this.onProgress?.(`Searching installed applications for "${query}"...`);
        const matches = await this.appDiscovery.search(query, 8);
        return matches.map(m => ({ id: m.app.id, name: m.app.name, source: m.app.source, confidence: Number(m.score.toFixed(2)) }));
      }
      case 'launch_application': {
        const args = launchAppInput.parse(call.arguments);
        if (!this.appDiscovery) throw new Error('Application discovery is unavailable.');
        await this.requireApproval(call, signal);
        if (args.appId) {
          const app = await this.appDiscovery.resolveById(args.appId);
          if (!app) throw new Error(`No discovered application with id ${args.appId}.`);
          this.onProgress?.(`Opening ${app.name}...`);
          return this.appDiscovery.launch(app, this.openAppPath);
        }
        this.onProgress?.(`Searching installed applications for "${args.query}"...`);
        const matches = await this.appDiscovery.search(args.query!, 5);
        if (!matches.length || matches[0].score < 0.55) {
          return { launched: false, reason: `No installed application matched "${args.query}".` };
        }
        if (matches.length > 1 && matches[0].score - matches[1].score < 0.08 && matches[0].score < 0.92) {
          return {
            launched: false,
            ambiguous: true,
            candidates: matches.slice(0, 4).map(m => ({ id: m.app.id, name: m.app.name, confidence: Number(m.score.toFixed(2)) }))
          };
        }
        this.onProgress?.(`Opening ${matches[0].app.name}...`);
        return this.appDiscovery.launch(matches[0].app, this.openAppPath);
      }
      case 'inspect_current_screen': {
        const args = inspectScreenInput.parse(call.arguments);
        if (!this.inspectScreen) throw new Error('Screen inspection is unavailable.');
        await this.requireApproval(call, signal);
        this.onProgress?.('Capturing and analyzing current screen...');
        return this.inspectScreen(args.question, Boolean(args.highlightTarget), signal);
      }
      case 'generate_long_form_content': {
        const args = longFormInput.parse(call.arguments);
        if (!this.runLongForm) throw new Error('Long-form generation is unavailable.');
        this.onProgress?.(`Generating complete ${args.kind ?? 'long-form'} content...`);
        return this.runLongForm(args.prompt, args.kind, signal);
      }
      case 'direct_write_to_app': {
        const args = directWriteInput.parse(call.arguments);
        if (!this.runDirectWrite) throw new Error('Direct streaming writing is unavailable.');
        await this.requireApproval(call, signal);
        this.onProgress?.(`Opening ${args.targetApp} and streaming content...`);
        return this.runDirectWrite(args, signal);
      }
      case 'generate_document': {
        const args = documentInput.parse(call.arguments);
        await this.requireApproval(call, signal);
        this.onProgress?.(`Generating ${args.format.toUpperCase()} document...`);
        return generateDocumentFile(args);
      }
      case 'get_display_information': {
        if (!this.screenControl) throw new Error('Screen information is unavailable.');
        return this.screenControl.displayInfo();
      }
      case 'start_screen_sharing': {
        if (!this.screenControl) throw new Error('Live screen sharing is unavailable.');
        await this.requireApproval(call, signal);
        this.onProgress?.('Starting live screen sharing...');
        return this.screenControl.startSharing();
      }
      case 'stop_screen_sharing': {
        if (!this.screenControl) throw new Error('Live screen sharing is unavailable.');
        return this.screenControl.stopSharing();
      }
      case 'clear_screen_annotations': {
        this.screenControl?.clearAnnotations();
        return { cleared: true };
      }
      case 'os_get_volume':
      case 'os_set_volume':
      case 'os_adjust_volume':
      case 'os_set_mute':
      case 'os_get_brightness':
      case 'os_set_brightness':
      case 'os_adjust_brightness':
      case 'os_media_control':
      case 'os_get_power_battery':
      case 'os_power_action':
      case 'os_get_network_status':
      case 'os_get_system_info':
      case 'os_window_manage':
      case 'os_open_settings_page': {
        const osTool = call.name as OsToolName;
        if (!this.windowsControl) throw new Error('Windows OS control service is unavailable.');
        if (!osReadOnlyTools.has(osTool)) await this.requireApproval(call, signal);
        return this.windowsControl.execute(osTool, call.arguments, this.openExternalUri, signal);
      }
    }
  }

  private async requireApproval(call: ToolCall, signal?: AbortSignal): Promise<void> {
    const timeout = AbortSignal.timeout(30_000);
    const approved = await Promise.race([
      this.approve(call),
      new Promise<never>((_, reject) => timeout.addEventListener('abort', () => reject(new Error('Approval timed out.')), { once: true })),
      new Promise<never>((_, reject) => signal?.addEventListener('abort', () => reject(new Error('Agent task cancelled.')), { once: true }))
    ]);
    if (signal?.aborted) throw new Error('Agent task cancelled.');
    if (!approved) throw new Error('Permission denied.');
  }

  private record(name: ToolName, status: ToolEvent['status'], detail: string): void {
    this.events.push({ name, status, detail, at: new Date().toISOString() });
    if (this.events.length > 200) this.events.shift();
  }
}
