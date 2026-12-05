#!/usr/bin/env node
/**
 * `npm run check:conformance`: the internal conformance checks, where this copy of the repository has
 * them: the reference renders, the review manifest (and the rulings it reads) and the visual sign-off
 * ledger. A copy without them has nothing to check.
 */
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'ai', 'conformance');
if (!existsSync(path.join(dir, 'manifest.mjs'))) {
    console.log('conformance: no review files in this copy; nothing to check');
    process.exit(0);
}
const step = (file, ...args) => spawnSync(process.execPath, [path.join(dir, file), ...args], {stdio: 'inherit'}).status ?? 1;
const statuses = [step('golden.mjs'), step('manifest.mjs', '--check'), step('signoff.mjs')];
process.exit(statuses.find(s => s !== 0) ?? 0);
