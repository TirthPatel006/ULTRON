import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  SkillRegistry,
  buildSkillMarkdown,
  parseGitHubSkillUrl,
  parseSkillMarkdown
} from './skills.js';

describe('Universal Agent Skills runtime', () => {
  it('parses SKILL.md YAML frontmatter, provider origin, license, and compatibility', () => {
    const md = buildSkillMarkdown({
      name: 'Desktop Automation',
      description: 'Control Windows apps safely.',
      providerOrigin: 'claude',
      category: 'Automation',
      license: 'Apache-2.0',
      publisher: 'anthropics',
      triggers: ['open app', 'window'],
      permissions: ['desktop_control'],
      instructions: '# Steps\n1. Launch target app.'
    });
    const parsed = parseSkillMarkdown(md);
    expect(parsed.name).toBe('desktop-automation');
    expect(parsed.providerOrigin).toBe('claude');
    expect(parsed.license).toBe('Apache-2.0');
    expect(parsed.publisher).toBe('anthropics');
    expect(parsed.triggers).toEqual(['open app', 'window']);
  });

  it('discovers built-in and custom skills with progressive disclosure and duplicate guard', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultron-skills-'));
    try {
      const builtInDir = path.join(tmp, 'builtin');
      const userDir = path.join(tmp, 'user');
      fs.mkdirSync(path.join(builtInDir, 'doc-writer'), { recursive: true });
      fs.writeFileSync(
        path.join(builtInDir, 'doc-writer', 'SKILL.md'),
        buildSkillMarkdown({
          name: 'doc-writer',
          description: 'Write full essays into Notepad or Word.',
          triggers: ['essay', 'notepad'],
          instructions: 'Use direct_write_to_app for full-length documents.'
        }),
        'utf8'
      );

      const registry = new SkillRegistry({
        builtInDirs: [builtInDir],
        userSkillsDir: userDir,
        stateFilePath: path.join(tmp, 'skills-state.json'),
        fetchFn: async () => new Response(JSON.stringify({ skills: [] }), { status: 200 })
      });

      expect(registry.listSkills().length).toBe(1);
      expect(registry.findRelevantSkills('Open Notepad and write a 500-word essay').length).toBe(1);

      const created = registry.createCustomSkill({
        name: 'Git Status Helper',
        description: 'Summarize repository changes cleanly.',
        triggers: ['git status'],
        instructions: 'Run git status before committing.'
      });
      expect(created.providerOrigin).toBe('custom');
      expect(() => registry.createCustomSkill({
        name: 'Git Status Helper',
        description: 'Duplicate',
        instructions: 'Nope'
      })).toThrow();

      const catalog = await registry.discoverCatalog({ filter: 'claude' });
      expect(catalog.entries.some(e => e.name === 'pdf')).toBe(true);
      expect(catalog.entries.every(e => e.providerOrigin === 'claude')).toBe(true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('validates GitHub URLs including tree/branch/subpath and rejects non-https', () => {
    expect(parseGitHubSkillUrl('https://github.com/anthropics/skills/tree/main/skills/pdf')).toEqual({
      owner: 'anthropics',
      repo: 'skills',
      branch: 'main',
      subPath: 'skills/pdf'
    });
    expect(parseGitHubSkillUrl('http://evil.example.com/owner/repo')).toBeNull();
  });
});
