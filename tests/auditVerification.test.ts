import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {SUITES} from '../src/registry/suites.ts';
import {ALL_TOOLS, getSuiteById, getToolById} from '../src/registry/toolsRegistry.ts';
import {isPrivateIp, validatePublicUrl} from '../serverNetworkGuard.ts';

test('Full 97-suite / 2,737-tool registry integrity & suite routing', () => {
  assert.equal(SUITES.length, 97);
  assert.equal(ALL_TOOLS.length, 2737);

  const ids = new Set<string>();
  const batchNums = new Set<string>();
  for (const tool of ALL_TOOLS) {
    assert.ok(tool.id, 'Tool id must be non-empty');
    assert.equal(ids.has(tool.id), false, `Duplicate tool id: ${tool.id}`);
    ids.add(tool.id);

    assert.ok(getSuiteById(tool.suiteId), `Missing suite for tool ${tool.id}: ${tool.suiteId}`);
    assert.ok(getToolById(tool.id), `getToolById failed for ${tool.id}`);
    assert.ok(tool.componentKey, `Missing componentKey on ${tool.id}`);
    if (tool.batchNumber) {
      assert.equal(batchNums.has(tool.batchNumber), false, `Duplicate batchNumber: ${tool.batchNumber}`);
      batchNums.add(tool.batchNumber);
    }
  }

  const routerSrc = fs.readFileSync(path.resolve('src/suites/ToolRouter.tsx'), 'utf8');
  const suiteDirs = fs
    .readdirSync(path.resolve('src/suites'))
    .filter((d) => fs.statSync(path.resolve('src/suites', d)).isDirectory());

  for (const suite of SUITES) {
    assert.equal(routerSrc.includes(`'${suite.id}'`), true, `ToolRouter missing route for ${suite.id}`);
    const num = suite.id.replace('suite-', '');
    const dir = suiteDirs.find((d) => d.startsWith(`suite${num}-`) || d === `suite${num}`);
    assert.ok(dir, `Missing suite folder for ${suite.id}`);

    const suitePath = path.resolve('src/suites', dir);
    const files = fs.readdirSync(suitePath).filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'));
    let combined = '';
    for (const f of files) {
      combined += fs.readFileSync(path.join(suitePath, f), 'utf8');
    }
    const indexSrc = fs.readFileSync(path.join(suitePath, 'index.tsx'), 'utf8');
    for (const m of indexSrc.matchAll(/from\s+['"](\.\.[^'"]+)['"]/g)) {
      for (const ext of ['.tsx', '.ts', '/index.tsx']) {
        const resolved = path.resolve(suitePath, m[1] + ext);
        if (fs.existsSync(resolved)) {
          combined += fs.readFileSync(resolved, 'utf8');
          break;
        }
      }
    }

    const suiteTools = ALL_TOOLS.filter((t) => t.suiteId === suite.id);
    assert.ok(suiteTools.length > 0, `Empty suite: ${suite.id}`);
    for (const t of suiteTools) {
      const hasHandler = combined.includes(`'${t.componentKey}'`) || combined.includes(`"${t.componentKey}"`);
      assert.equal(hasHandler, true, `Tool ${t.id} key "${t.componentKey}" missing in ${dir}`);
    }
  }
});

test('Server network guard blocks private, mapped, bracketed IPv6, and non-HTTP targets', async () => {
  const blockedIps = [
    '127.0.0.1',
    '10.0.0.1',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '::1',
    '::',
    '[::1]',
    'fe80::1%eth0',
    'fc00::1',
    'fd12:3456::1',
    '::ffff:127.0.0.1',
    '[::ffff:127.0.0.1]',
    '::ffff:172.16.0.1',
    '::ffff:100.64.0.1',
    '::ffff:7f00:1',
    '::ffff:a9fe:a9fe',
    '64:ff9b::10.0.0.1',
  ];
  for (const ip of blockedIps) {
    assert.equal(isPrivateIp(ip), true, `Expected blocked private/reserved IP: ${ip}`);
  }

  for (const pub of ['1.1.1.1', '8.8.8.8', '2606:4700:4700::1111']) {
    assert.equal(isPrivateIp(pub), false, `Expected allowed public IP: ${pub}`);
  }

  const blockedUrls = [
    'http://[::1]/',
    'http://[::ffff:172.16.0.1]/admin',
    'http://[::ffff:a9fe:a9fe]/latest/meta-data/',
    'http://[::ffff:7f00:1]/',
    'http://localhost:3000/',
    'http://internal.local/',
    'file:///etc/passwd',
  ];
  for (const u of blockedUrls) {
    await assert.rejects(() => validatePublicUrl(u), /not permitted|Only HTTP/i, `Expected rejection for ${u}`);
  }

  const allowed = await validatePublicUrl('https://1.1.1.1/dns-query');
  assert.equal(allowed.hostname, '1.1.1.1');
  assert.deepEqual(allowed.resolvedIps, ['1.1.1.1']);
});

test('Global EVERYTHING Rule: zero user-provided API key inputs or mandatory paid endpoints across all 97 suites', () => {
  const forbiddenPatterns = [
    /omdbapi\.com/i,
    /Optional OMDb API key/i,
    /Enter your.*API key/i,
    /GEMINI_API_KEY/,
    /OPENAI_API_KEY/i,
  ];

  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (fs.statSync(full).isDirectory()) {
        out.push(...walk(full));
      } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
        out.push(full);
      }
    }
    return out;
  };

  for (const file of walk(path.resolve('src'))) {
    const content = fs.readFileSync(file, 'utf8');
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `Forbidden API-key pattern ${pattern} found in ${file}`
      );
    }
  }
});
