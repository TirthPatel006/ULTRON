import React, { useEffect, useState } from 'react';

export type AiJobView = { id: string; title: string; prompt: string; model: string; dueAt: string; repeatMinutes?: number; completedAt?: string; cancelledAt?: string };
export type AiJobHistory = { jobId: string; at: string; status: 'completed' | 'failed' | 'cancelled'; result: string };
export type BackgroundAiBridge = {
  listAiJobs(): Promise<AiJobView[]>;
  addAiJob(value: unknown): Promise<AiJobView>;
  cancelAiJob(id: string): Promise<boolean>;
  aiJobHistory(): Promise<AiJobHistory[]>;
};

export function BackgroundAiPanel({ bridge, model }: { bridge: BackgroundAiBridge; model: string }) {
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [repeatMinutes, setRepeatMinutes] = useState('');
  const [jobs, setJobs] = useState<AiJobView[]>([]);
  const [history, setHistory] = useState<AiJobHistory[]>([]);
  const [status, setStatus] = useState('');
  const refresh = () => Promise.all([bridge.listAiJobs(), bridge.aiJobHistory()]).then(([items, events]) => { setJobs(items); setHistory(events); });
  useEffect(() => { void refresh().catch(error => setStatus(String(error))); }, [bridge]);
  async function add() {
    try {
      if (!dueAt || Number.isNaN(Date.parse(dueAt))) throw new Error('Choose a valid date and time.');
      await bridge.addAiJob({ title, prompt, model, dueAt: new Date(dueAt).toISOString(), ...(repeatMinutes ? { repeatMinutes: Number(repeatMinutes) } : {}) });
      setTitle(''); setPrompt(''); setDueAt(''); setStatus('SCHEDULED'); await refresh();
    } catch (error) { setStatus(String(error)); }
  }
  return <div className="panel"><div className="sectionLabel">SCHEDULED AI TASKS</div><p className="muted">A scheduled prompt sends its text to Gemini at the chosen time. Recurring tasks may consume API quota. Each new task requires desktop approval.</p><label>TITLE<input value={title} onChange={event => setTitle(event.target.value)} maxLength={200}/></label><label>PROMPT<textarea value={prompt} onChange={event => setPrompt(event.target.value)} maxLength={4000}/></label><label>RUN AT<input type="datetime-local" value={dueAt} onChange={event => setDueAt(event.target.value)}/></label><label>REPEAT MINUTES (OPTIONAL)<input type="number" min="5" max="525600" value={repeatMinutes} onChange={event => setRepeatMinutes(event.target.value)}/></label><button className="primary" disabled={!title.trim() || !prompt.trim() || !dueAt || !model} onClick={add}>SCHEDULE TASK</button>{status && <p>{status}</p>}<div className="sectionLabel">JOBS</div>{jobs.map(job => <div className="logLine" key={job.id}><strong>{job.title}</strong> · {job.cancelledAt ? 'CANCELLED' : job.completedAt ? 'COMPLETE' : `NEXT ${new Date(job.dueAt).toLocaleString()}`}{!job.cancelledAt && !job.completedAt && <button className="smallButton" onClick={async () => { await bridge.cancelAiJob(job.id); await refresh(); }}>CANCEL</button>}</div>)}<div className="sectionLabel">HISTORY</div>{history.slice(-20).reverse().map((event, index) => <div className="logLine" key={`${event.jobId}-${event.at}-${index}`}>{new Date(event.at).toLocaleString()} · {event.status} · {event.result}</div>)}</div>;
}
