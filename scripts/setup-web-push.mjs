#!/usr/bin/env node
// Makes the key pair that lets this project push to browsers, and puts each
// half where it belongs:
//
//   - the public key in .env.local and .env.production, for the web app to
//     subscribe with
//   - the private key in the Supabase project's secrets, for the dispatcher
//
// The private key is never printed and never written inside the repository.
//
//   node scripts/setup-web-push.mjs --subject mailto:you@example.com
//
// `--subject` is how a push service reaches whoever runs this project if
// something goes wrong: a mailto: address or an https: page. It is sent to
// the push services (Google, Mozilla, Apple, Microsoft) with every push.
//
// Run it once. Running it again with --replace makes a new pair; browsers
// subscribe again on their next visit, and miss pushes until then.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(root, '.env.local');
const releaseEnvFile = join(root, '.env.production');
const PUBLIC_NAME = 'EXPO_PUBLIC_VAPID_PUBLIC_KEY';

function fail(message) {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const replace = args.includes('--replace');
const subject = args[args.indexOf('--subject') + 1];
if (!args.includes('--subject') || !/^(mailto:\S+@\S+|https:\/\/\S+)$/.test(subject ?? '')) {
  fail('Give a contact with --subject: a mailto: address or an https: page.');
}

const env = existsSync(envFile) ? readFileSync(envFile, 'utf8') : '';
const existing = new RegExp(`^${PUBLIC_NAME}=(\\S+)`, 'm').exec(env);
if (existing && !replace) {
  fail(
    `${PUBLIC_NAME} is already set in .env.local, so web push looks set up.\n` +
      'Pass --replace to make a new key pair; browsers will have to subscribe again.',
  );
}

const base64Url = (bytes) => Buffer.from(bytes).toString('base64url');

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
  'sign',
  'verify',
]);
const publicKey = base64Url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
const { d: privateKey } = await crypto.subtle.exportKey('jwk', pair.privateKey);

// Handed to the CLI through a file only this user can read, so the private
// key does not show up in the process list or the shell history.
const scratch = mkdtempSync(join(tmpdir(), 'grow2gether-vapid-'));
const secretsFile = join(scratch, 'secrets.env');
try {
  writeFileSync(
    secretsFile,
    `VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}\nVAPID_SUBJECT=${subject}\n`,
    { mode: 0o600 },
  );
  execFileSync('supabase', ['secrets', 'set', '--env-file', secretsFile], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
} catch (error) {
  fail(
    'Could not store the keys in the Supabase project. Is the CLI installed, signed in and linked?\n' +
      String(error.stderr ?? error.message).trim(),
  );
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

const line = `${PUBLIC_NAME}=${publicKey}`;
/** Sets the public key in an env file, replacing an earlier one. */
function writeKey(file) {
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  writeFileSync(
    file,
    new RegExp(`^${PUBLIC_NAME}=`, 'm').test(text)
      ? text.replace(new RegExp(`^${PUBLIC_NAME}=.*$`, 'm'), line)
      : `${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${line}\n`,
  );
}
writeKey(envFile);
// The released web app is built from this file, which is committed. The
// public key is meant to be public; the private one never leaves Supabase.
writeKey(releaseEnvFile);

console.log('Web push is set up.');
console.log('- The public key is in .env.local and .env.production.');
console.log('  Restart the dev server to pick it up, and commit .env.production so that');
console.log('  the published web app is built with it.');
console.log('- The private key and the contact are in the Supabase project as function secrets.');
