import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkPluginRepo } from '../scripts/check.mjs';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

function withTempCopy(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'lineage-plugin-test-'));
  try {
    cpSync(repoRoot, dir, {
      recursive: true,
      filter: (src) => !src.includes('/.git') && !src.includes('/node_modules'),
    });
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('repository passes all Marketplace and dual-client checks', () => {
  assert.deepEqual(checkPluginRepo(repoRoot), []);
});

test('rejects non-bare MCP URLs with a path or trailing slash', () => {
  withTempCopy((dir) => {
    writeFileSync(
      join(dir, 'mcp_config.json'),
      JSON.stringify({ mcpServers: { lineage: { url: 'https://mcp.lineage.dog/mcp' } } }, null, 2),
    );
    const errs = checkPluginRepo(dir);
    assert.ok(errs.some((e) => e.includes('mcp_config.json: url must be bare')));
  });
});

test('rejects unknown top-level plugin.json keys and version skew', () => {
  withTempCopy((dir) => {
    const manifest = JSON.parse(readFileSync(join(dir, 'plugin.json'), 'utf8'));
    manifest.unknownField = true;
    manifest.version = '2.0.0';
    writeFileSync(join(dir, 'plugin.json'), JSON.stringify(manifest, null, 2));
    const errs = checkPluginRepo(dir);
    assert.ok(errs.some((e) => e.includes('unsupported top-level key "unknownField"')));
    assert.ok(errs.some((e) => e.includes('"version" must match plugin.json')));
  });
});

test('rejects planted tokens, local home paths, and binary files', () => {
  withTempCopy((dir) => {
    const fakePath = ['', 'Users', 'alice', 'secret.txt'].join('/');
    writeFileSync(join(dir, 'README.md'), `# Leak\nAuthorization: Bearer supersecrettokenvalue123456\n${fakePath}\n`);
    writeFileSync(join(dir, 'assets/bad.bin'), Buffer.from([0x00, 0x01, 0x02]));
    const errs = checkPluginRepo(dir);
    assert.ok(errs.some((e) => e.includes('authorization token')));
    assert.ok(errs.some((e) => e.includes('local macOS home path')));
    assert.ok(errs.some((e) => e.includes('binary files are not allowed')));
  });
});
