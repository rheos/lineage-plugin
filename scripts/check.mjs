#!/usr/bin/env node
// Validate Antigravity Marketplace rules, Claude Code manifests, MCP bare-origin
// invariants, skill frontmatter, and repo-wide secret/path hygiene.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ALLOWED_MANIFEST_KEYS = new Set([
  '$schema',
  'name',
  'displayName',
  'description',
  'version',
  'disabled',
  'logo',
  'suggestedPrompts',
  'skills',
  'author',
  'homepage',
  'repository',
  'license',
  'keywords',
  'extensions',
]);

const SECRET_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/g, 'private key'],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/-]{16,}/g, 'authorization token'],
  [/\bsk-ant-[A-Za-z0-9_-]{8,}/g, 'Anthropic key'],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/g, 'GitHub token'],
  [/\bAKIA[0-9A-Z]{16}\b/g, 'AWS access key'],
  [/postgres(ql)?:\/\/\S+:\S+@/g, 'database connection string'],
  [/\/Users\/[A-Za-z0-9._-]+/g, 'local macOS home path'],
];

const SKIP_REL = new Set(['scripts/check.mjs', 'test/check.test.mjs']);

export function checkPluginRepo(rootDir) {
  const root = resolve(rootDir);
  const errors = [];
  const fail = (msg) => errors.push(msg);

  const readJson = (rel) => {
    const full = join(root, rel);
    if (!existsSync(full)) {
      fail(`${rel}: missing required file`);
      return null;
    }
    try {
      return JSON.parse(readFileSync(full, 'utf8'));
    } catch (err) {
      fail(`${rel}: invalid JSON (${err.message})`);
      return null;
    }
  };

  // 1. Antigravity plugin.json
  const agy = readJson('plugin.json');
  if (agy) {
    for (const k of Object.keys(agy)) {
      if (!ALLOWED_MANIFEST_KEYS.has(k)) {
        fail(`plugin.json: unsupported top-level key "${k}"`);
      }
    }
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(agy.name || '')) {
      fail('plugin.json: "name" must be lowercase kebab-case');
    }
    if (!agy.displayName || /^(Antigravity|Gemini|Claude|Cursor)\b/i.test(agy.displayName) || /\b(Plugin|MCP)$/i.test(agy.displayName)) {
      fail('plugin.json: "displayName" must name the product without leading platform names or trailing Plugin/MCP');
    }
    const descLen = (agy.description || '').length;
    if (descLen < 80 || descLen > 160) {
      fail(`plugin.json: "description" length (${descLen}) should be between 80 and 160 characters for Marketplace cards`);
    }
    if (!/^\d+\.\d+\.\d+$/.test(agy.version || '')) {
      fail('plugin.json: "version" must be MAJOR.MINOR.PATCH semver');
    }
    if (!agy.logo || agy.logo.startsWith('/') || /^https?:\/\//i.test(agy.logo)) {
      fail('plugin.json: "logo" must be a relative path inside the plugin');
    } else {
      const logoPath = join(root, agy.logo);
      if (!existsSync(logoPath)) {
        fail(`plugin.json: logo file "${agy.logo}" does not exist`);
      } else if (agy.logo.endsWith('.svg')) {
        const svg = readFileSync(logoPath, 'utf8');
        const vb = svg.match(/viewBox="\s*([-\d.]+)\s+([-\d.]+)\s+([\d.]+)\s+([\d.]+)\s*"/);
        if (!vb || Number(vb[3]) !== Number(vb[4]) || Number(vb[3]) < 128) {
          fail(`${agy.logo}: SVG viewBox must be 1:1 square and >= 128x128`);
        }
      }
    }
    if (!Array.isArray(agy.suggestedPrompts) || agy.suggestedPrompts.length < 1 || agy.suggestedPrompts.length > 3 || agy.suggestedPrompts.some((p) => typeof p !== 'string' || !p.trim())) {
      fail('plugin.json: "suggestedPrompts" must contain 1 to 3 non-empty strings');
    }
    if (!agy.author || typeof agy.author !== 'object' || !agy.author.name || !/^https:\/\/\S+$/.test(agy.author.url || '')) {
      fail('plugin.json: "author" must include "name" and an https:// "url"');
    }
    for (const urlField of ['homepage', 'repository']) {
      if (!/^https:\/\/\S+$/.test(agy[urlField] || '')) {
        fail(`plugin.json: "${urlField}" must be an https:// URL`);
      }
    }
    if (!agy.license || !existsSync(join(root, 'LICENSE'))) {
      fail('plugin.json: "license" and root LICENSE file are required');
    }
  }

  // 2. MCP server configs (bare https://mcp.lineage.dog, no path, no static headers/secrets)
  for (const mcpRel of ['mcp_config.json', '.mcp.json']) {
    const mcp = readJson(mcpRel);
    if (!mcp) continue;
    const srv = mcp.mcpServers?.lineage;
    if (!srv) {
      fail(`${mcpRel}: missing mcpServers.lineage`);
      continue;
    }
    if (srv.url !== 'https://mcp.lineage.dog') {
      fail(`${mcpRel}: url must be bare "https://mcp.lineage.dog" (got "${srv.url}")`);
    }
    if (srv.headers || srv.env || srv.oauth?.clientSecret) {
      fail(`${mcpRel}: must not contain static headers, env vars, or clientSecret`);
    }
  }

  // 3. Claude Code manifests
  const ccPlugin = readJson('.claude-plugin/plugin.json');
  const ccMarket = readJson('.claude-plugin/marketplace.json');
  if (agy && ccPlugin) {
    if (ccPlugin.name !== agy.name) {
      fail('.claude-plugin/plugin.json: "name" must match plugin.json');
    }
    if (ccPlugin.version !== agy.version) {
      fail('.claude-plugin/plugin.json: "version" must match plugin.json');
    }
  }
  if (ccMarket && (!Array.isArray(ccMarket.plugins) || ccMarket.plugins[0]?.name !== 'lineage')) {
    fail('.claude-plugin/marketplace.json: must list the "lineage" plugin');
  }

  // 4. Skills frontmatter & folder match
  const skillsDir = join(root, 'skills');
  if (!existsSync(skillsDir)) {
    fail('skills/: missing skills directory');
  } else {
    for (const entry of readdirSync(skillsDir)) {
      const dirPath = join(skillsDir, entry);
      if (!statSync(dirPath).isDirectory()) continue;
      const skillRel = `skills/${entry}/SKILL.md`;
      const skillPath = join(root, skillRel);
      if (!existsSync(skillPath)) {
        fail(`${skillRel}: missing SKILL.md`);
        continue;
      }
      const content = readFileSync(skillPath, 'utf8');
      const fm = content.match(/^---\n([\s\S]*?)\n---\n/);
      if (!fm) {
        fail(`${skillRel}: missing YAML frontmatter`);
        continue;
      }
      const nameMatch = fm[1].match(/^name:\s*(.+)$/m);
      const descMatch = fm[1].match(/^description:\s*(.+)$/m);
      if (!nameMatch || nameMatch[1].trim() !== entry) {
        fail(`${skillRel}: frontmatter name must match folder "${entry}"`);
      }
      if (!descMatch || descMatch[1].trim().length < 10 || descMatch[1].trim().length > 1024) {
        fail(`${skillRel}: frontmatter description must be 10 to 1024 characters`);
      }
      if (!content.includes('guide_get')) {
        fail(`${skillRel}: must instruct the agent to call guide_get`);
      }
    }
  }

  if (!existsSync(join(root, 'README.md'))) {
    fail('README.md: missing required file');
  }

  // 5. Repo-wide binary, secret, path, and punctuation scrub
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      if (name === '.git' || name === 'node_modules' || name === '.DS_Store') continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) {
        walk(p);
      } else {
        const rel = relative(root, p).split('\\').join('/');
        if (SKIP_REL.has(rel)) continue;
        const buf = readFileSync(p);
        if (buf.subarray(0, 8192).includes(0)) {
          fail(`${rel}: binary files are not allowed`);
          continue;
        }
        const text = buf.toString('utf8');
        for (const [re, label] of SECRET_PATTERNS) {
          re.lastIndex = 0;
          if (re.test(text)) {
            fail(`${rel}: matched forbidden ${label}`);
          }
        }
        if ((rel.endsWith('.md') || rel.endsWith('.json')) && text.includes('\u2014')) {
          fail(`${rel}: contains an em dash`);
        }
      }
    }
  };
  walk(root);

  return errors;
}

const isMain = resolve(process.argv[1] || '') === fileURLToPath(import.meta.url);
if (isMain) {
  const target = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..');
  const errs = checkPluginRepo(target);
  if (errs.length > 0) {
    for (const e of errs) console.error(`FAIL: ${e}`);
    process.exit(1);
  }
  console.log('clean');
}
