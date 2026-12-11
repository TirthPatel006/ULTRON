import React, { useEffect, useState } from 'react';
type SavedServer = { id:string; transport:'http'|'stdio'; url?:string; command?:string; connected:boolean };
export type McpBridge = { connectMcp(config: unknown): Promise<{name:string;description?:string}[]>; mcpTools(id:string): Promise<{name:string;description?:string}[]>; callMcp(id:string,name:string,args:Record<string,unknown>): Promise<unknown>; disconnectMcp(id:string): Promise<void>; savedMcp():Promise<SavedServer[]>; forgetMcp(id:string):Promise<boolean> };
export function IntegrationsPanel({ bridge }: {bridge:McpBridge}) {
  const [id,setId]=useState('');
  const [transport,setTransport]=useState<'stdio'|'http'>('http');
  const [target,setTarget]=useState('');
  const [tools,setTools]=useState<{name:string;description?:string}[]>([]);
  const [connected,setConnected]=useState(false);
  const [selected,setSelected]=useState('');
  const [argumentsText,setArgumentsText]=useState('{}');
  const [result,setResult]=useState('');
  const [saved,setSaved]=useState<SavedServer[]>([]);
  const refreshSaved=()=>bridge.savedMcp().then(setSaved).catch(error=>setResult(String(error)));
  useEffect(()=>{void refreshSaved();},[bridge]);
  async function connect() {
    try {
      const config=transport==='http'?{id,transport,url:target}:{id,transport,command:target,args:[]};
      setTools(await bridge.connectMcp(config)); setConnected(true); setResult('CONNECTED'); await refreshSaved();
    } catch(error) {setResult(String(error));}
  }
  async function call() {
    try {const args=JSON.parse(argumentsText) as Record<string,unknown>; setResult(JSON.stringify(await bridge.callMcp(id,selected,args),null,2));}
    catch(error){setResult(String(error));}
  }
  return <div className="panel"><div className="sectionLabel">MCP INTEGRATIONS</div><p className="muted">Connecting a server and each tool call requires a desktop approval dialog. Saved servers are encrypted and require approval again when reconnecting.</p><div className="sectionLabel">SAVED SERVERS</div>{saved.map(server=><div className="logLine" key={server.id}><strong>{server.id}</strong> · {server.transport.toUpperCase()} · {server.connected?'CONNECTED':'DISCONNECTED'} <button className="smallButton" onClick={()=>{setId(server.id);setTransport(server.transport);setTarget(server.transport==='http'?server.url??'':server.command??'');}}>LOAD</button><button className="smallButton" disabled={server.connected} onClick={async()=>{await bridge.forgetMcp(server.id);await refreshSaved();}}>FORGET</button></div>)}<label>SERVER ID<input value={id} onChange={e=>setId(e.target.value)}/></label><label>TRANSPORT<select value={transport} onChange={e=>setTransport(e.target.value as 'stdio'|'http')}><option value="http">STREAMABLE HTTP</option><option value="stdio">LOCAL STDIO</option></select></label><label>{transport==='http'?'HTTPS URL':'COMMAND PATH'}<input value={target} onChange={e=>setTarget(e.target.value)}/></label><button className="primary" onClick={connect} disabled={connected}>CONNECT</button>{connected&&<button className="smallButton" onClick={async()=>{await bridge.disconnectMcp(id);setConnected(false);setTools([]);setResult('DISCONNECTED');await refreshSaved();}}>DISCONNECT</button>}{connected&&<><label>AVAILABLE TOOLS<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">SELECT TOOL</option>{tools.map(tool=><option key={tool.name}>{tool.name}</option>)}</select></label><label>JSON ARGUMENTS<input value={argumentsText} onChange={e=>setArgumentsText(e.target.value)}/></label><button className="smallButton" disabled={!selected} onClick={call}>RUN TOOL</button></>}<pre>{result}</pre></div>;
}
