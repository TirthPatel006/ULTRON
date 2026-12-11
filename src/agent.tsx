import React, { useState } from 'react';
export type AgentBridge = {runAgent(calls:unknown):Promise<unknown[]>;askAgent(prompt:string,model:string):Promise<{text:string;steps:number}>;cancelAgent():Promise<void>;agentHistory():Promise<{name:string;status:string;at:string;detail:string}[]>};
export function AgentPanel({bridge,model}:{bridge:AgentBridge;model:string}) {
  const [tool,setTool]=useState('current_time');
  const [args,setArgs]=useState('{}');
  const [result,setResult]=useState('');
  const [prompt,setPrompt]=useState('');
  const [history,setHistory]=useState<{name:string;status:string;at:string;detail:string}[]>([]);
  const [busy,setBusy]=useState(false);
  async function run(){try{setResult(JSON.stringify(await bridge.runAgent([{name:tool,arguments:JSON.parse(args)}]),null,2));setHistory(await bridge.agentHistory());}catch(error){setResult(String(error));}}
  async function ask(){setBusy(true);try{setResult('THINKING');setResult(JSON.stringify(await bridge.askAgent(prompt,model),null,2));setHistory(await bridge.agentHistory());}catch(error){setResult(String(error));}finally{setBusy(false);}}
  return <div className="panel"><div className="sectionLabel">MODEL DIRECTED AGENT</div><p className="muted">Gemini may select validated tools. Memory writes and reminders require desktop approval.</p><label>REQUEST<input value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Ask ULTRON to use a tool"/></label><button className="primary" disabled={busy||!prompt.trim()||!model} onClick={ask}>RUN AGENT</button><button className="smallButton" disabled={!busy} onClick={() => bridge.cancelAgent()}>CANCEL</button><div className="sectionLabel">VALIDATED TOOLS</div><label>TOOL<select value={tool} onChange={e=>setTool(e.target.value)}>{['current_time','calculate','search_memory','save_memory','create_reminder'].map(name=><option key={name}>{name}</option>)}</select></label><label>JSON ARGUMENTS<input value={args} onChange={e=>setArgs(e.target.value)}/></label><button className="primary" onClick={run}>RUN TOOL</button><pre>{result}</pre><div className="sectionLabel">EXECUTION HISTORY</div>{history.map((event,index)=><div className="logLine" key={index}>{event.at} · {event.name} · {event.status}</div>)}</div>;
}
