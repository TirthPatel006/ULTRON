import { describe, expect, it } from 'vitest';
import { searchAppIndex, type DiscoveredApp } from './apps.js';

const sampleApps: DiscoveredApp[] = [
  { id: 'uwp:vscode', name: 'Visual Studio Code', source: 'start-menu', launchKind: 'path', target: 'C:\\Programs\\Code.lnk', aliases: ['visual studio code', 'vs code', 'vscode', 'code', 'code editor'] },
  { id: 'uwp:brave', name: 'Brave', source: 'store-app', launchKind: 'uwp', target: 'BraveSoftware.Brave', aliases: ['brave', 'brave browser'] },
  { id: 'uwp:calc', name: 'Calculator', source: 'store-app', launchKind: 'uwp', target: 'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App', aliases: ['calculator', 'calc'] },
  { id: 'uwp:notepad', name: 'Notepad', source: 'store-app', launchKind: 'uwp', target: 'Microsoft.WindowsNotepad_8wekyb3d8bbwe!App', aliases: ['notepad', 'text editor'] },
  { id: 'uwp:spotify', name: 'Spotify', source: 'store-app', launchKind: 'uwp', target: 'SpotifyAB.SpotifyMusic!Spotify', aliases: ['spotify'] }
];

describe('dynamic Windows app discovery & search', () => {
  it('resolves natural-language aliases like VS Code and code editor', () => {
    const m1 = searchAppIndex(sampleApps, 'VS Code');
    expect(m1[0]?.app.id).toBe('uwp:vscode');
    expect(m1[0]?.score).toBeGreaterThan(0.8);

    const m2 = searchAppIndex(sampleApps, 'my code editor');
    expect(m2[0]?.app.id).toBe('uwp:vscode');
  });

  it('resolves other installed apps dynamically without a hardcoded allowlist', () => {
    expect(searchAppIndex(sampleApps, 'Brave')[0]?.app.id).toBe('uwp:brave');
    expect(searchAppIndex(sampleApps, 'Spotify')[0]?.app.id).toBe('uwp:spotify');
    expect(searchAppIndex(sampleApps, 'NonexistentXYZApp')).toEqual([]);
  });
});
