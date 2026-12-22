#!/usr/bin/env node
/* Verify a complete data/Lua release against the shipped core and both SDK
 * artifacts, then execute the same native gate used by the browser updater.
 * This checks regression scenarios, not every card effect or a legal card pool.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const validation = require('../src/app/universal-rules-validation.js');
const probe = require('../src/app/universal-core-probe.js');
const runtime = require('../src/app/universal-core-runtime.js');
const decisions = require('../src/app/universal-core-decisions.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vendor = path.join(root, 'src/vendor/ocgcore');
const protocolVersion = 'ocgcore-wasm/0.1.7-api11.0-local-patched';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const assert = (ok, code, detail = '') => {
  if (!ok) throw Object.assign(new Error(code + (detail ? ': ' + detail : '')), { code });
};

function readRegular(filename, maximum, exactBytes) {
  const stat = fs.lstatSync(filename);
  assert(stat.isFile() && !stat.isSymbolicLink(), 'RELEASE_FILE_REQUIRED', path.basename(filename));
  assert(stat.size > 0 && stat.size <= maximum && (exactBytes === undefined || stat.size === exactBytes),
    'RELEASE_FILE_SIZE', path.basename(filename));
  const bytes = fs.readFileSync(filename);
  assert(bytes.length === stat.size, 'RELEASE_FILE_CHANGED', path.basename(filename));
  return bytes;
}

function argumentsOf(args) {
  const options = { report: path.join(root, '.cache/universal/rules-release-validation.json') };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--help' || args[i] === '-h') return { help: true };
    assert(['--directory', '--report'].includes(args[i]), 'CLI_ARGUMENT', args[i]);
    const name = args[i].slice(2);
    assert(args[i + 1] && !args[i + 1].startsWith('--') && !Object.hasOwn(options, name + 'Provided'), 'CLI_ARGUMENT', args[i]);
    options[name] = path.resolve(args[++i]);
    options[name + 'Provided'] = true;
  }
  assert(options.directory, 'CLI_ARGUMENT', '--directory is required');
  const protectedPaths = ['manifest.json', ...validation.names].map(name => path.join(options.directory, name));
  assert(!protectedPaths.includes(options.report) && !options.report.startsWith(vendor + path.sep), 'REPORT_OVERWRITES_INPUT');
  return options;
}

async function verify(options) {
  const report = {
    schema: 'ygo-native-rules-verification/v1',
    pass: false,
    scope: 'FIXED_NATIVE_REGRESSION_SCENARIOS_ONLY',
    universalCertified: false,
    nativeEngineMocked: false,
    networkUsed: false,
    directory: path.relative(root, options.directory),
    checks: []
  };
  const checked = (name, detail) => {
    report.checks.push({ name, pass: true, ...detail });
    console.log('PASS ' + name);
  };
  try {
    const receipt = validation.parse(readRegular(path.join(vendor, 'source-receipt.json'), 1024 * 1024));
    assert(JSON.stringify(receipt.coreApi) === '[11,0]', 'CORE_API_MISMATCH');
    const artifacts = {};
    const wasmBinary = readRegular(path.join(vendor, 'core.sync.wasm'), 32 * 1024 * 1024);
    artifacts.coreHash = hash(wasmBinary);
    assert(artifacts.coreHash === receipt.wasmSha256, 'CORE_ARTIFACT_HASH');
    for (const name of ['sdk.node.mjs', 'sdk.browser.js']) {
      const descriptor = receipt.sdkArtifacts?.[name];
      assert(descriptor && /^[a-f0-9]{64}$/.test(descriptor.sha256) && Number.isSafeInteger(descriptor.bytes), 'SDK_RECEIPT', name);
      const bytes = readRegular(path.join(vendor, name), 2 * 1024 * 1024, descriptor.bytes);
      assert(hash(bytes) === descriptor.sha256, 'SDK_ARTIFACT_HASH', name);
      artifacts[name] = { bytes: bytes.length, sha256: hash(bytes) };
    }
    report.executedArtifacts = artifacts;
    checked('Shipped WASM and Node/browser SDK artifacts match their source receipt');

    const manifestBytes = readRegular(path.join(options.directory, 'manifest.json'), 1024 * 1024);
    report.manifestSha256 = hash(manifestBytes);
    const release = validation.parse(manifestBytes);
    const currentBinding = {
      coreHash: artifacts.coreHash,
      sdkHash: artifacts['sdk.browser.js'].sha256,
      protocolVersion
    };
    validation.release(release, currentBinding);
    report.binding = release.binding;
    report.sequence = release.sequence;
    report.cardDataCommit = release.cardDataCommit;
    checked('Manifest requires the same embedded core, browser SDK and protocol');

    const files = {};
    report.files = {};
    for (const name of validation.names) {
      files[name] = readRegular(path.join(options.directory, name), 32 * 1024 * 1024, release.files[name].bytes);
      report.files[name] = { bytes: files[name].length, sha256: hash(files[name]) };
    }
    const validated = await validation.unpack({ release, files }, { currentBinding, crypto: crypto.webcrypto });
    report.counts = validated.counts;
    checked('All compressed bytes, complete source index, card records, aliases and notices validate');

    const scriptsMap = { ...validated.scriptsPack.scriptsMap };
    for (const [alias, target] of Object.entries(validated.scriptsPack.aliases)) scriptsMap[alias] = scriptsMap[target];
    const sdk = await import(pathToFileURL(path.join(vendor, 'sdk.node.mjs')).href);
    let freshFactories = 0;
    const result = await probe.run({
      sdk, wasmBinary, binding: release.binding,
      cardDataMap: validated.cardDataPack.cardDataMap,
      scriptsMap,
      coreFactory: initializer => { freshFactories++; return sdk.default({ ...initializer, wasmBinary }); }
    }, { runtime, decisions });
    assert(result.pass === true && result.freshReplays === 3 && result.checks?.join('|') === 'DRAW_AND_RECOVERY|EMPTY_DECK_RESTRICTION|XYZ_MATERIALS', 'NATIVE_PROBE_INCOMPLETE');
    assert(freshFactories === 6, 'FRESH_NATIVE_FACTORY_COUNT', String(freshFactories));
    report.nativeProbe = {
      pass: result.pass, checks: result.checks.length, checkNames: result.checks,
      freshReplays: result.freshReplays, freshFactories,
      scope: result.scope, universalCertified: result.universalCertified
    };
    checked('Three actual native regressions and three independently created replays pass');
    report.pass = true;
  } catch (error) {
    report.error = { code: error.code || 'RELEASE_VERIFICATION_FAILED', message: error.message };
    report.checks.push({ name: 'Release verification', pass: false, ...report.error });
    console.error('FAIL ' + report.error.code + ': ' + report.error.message);
  } finally {
    fs.mkdirSync(path.dirname(options.report), { recursive: true });
    fs.writeFileSync(options.report, JSON.stringify(report, null, 2) + '\n');
  }
  console.log(JSON.stringify({ pass: report.pass, checks: report.checks.length, sequence: report.sequence,
    manifestSha256: report.manifestSha256, report: options.report }));
  if (!report.pass) process.exitCode = 1;
}

try {
  const options = argumentsOf(process.argv.slice(2));
  if (options.help) console.log('Usage: node tools/verify_universal_rules_release.mjs --directory PACKET_DIRECTORY [--report REPORT_JSON]');
  else await verify(options);
} catch (error) {
  console.error(error.code || 'RELEASE_VERIFICATION_FAILED', error.message);
  process.exitCode = 1;
}
