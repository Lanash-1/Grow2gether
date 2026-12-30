import assert from 'node:assert/strict';
import { test } from 'node:test';

import { purgeFolder, type Entry, type Folder } from './purge.ts';

/** A stand-in for a storage bucket, holding file paths. */
function bucket(paths: string[], options: { stuck?: boolean } = {}) {
  const files = new Set(paths);
  const calls = { list: 0, remove: 0 };
  const storage: Folder = {
    async list(path, limit) {
      calls.list += 1;
      const inside = new Map<string, Entry>();
      for (const file of files) {
        if (!file.startsWith(`${path}/`)) continue;
        const [name, ...rest] = file.slice(path.length + 1).split('/');
        inside.set(name, { name, id: rest.length === 0 ? `id-${file}` : null });
      }
      return [...inside.values()].slice(0, limit);
    },
    async remove(targets) {
      calls.remove += 1;
      assert.ok(targets.length <= 100);
      if (!options.stuck) targets.forEach((target) => files.delete(target));
    },
  };
  return { storage, files, calls };
}

test('every file of the person is deleted, in every folder, and nobody else’s', async () => {
  const { storage, files } = bucket([
    'ana/habit-1/2026-12-01-1.jpg',
    'ana/habit-1/2026-12-02-1.jpg',
    'ana/habit-2/2026-12-01-1.jpg',
    'ana/goal-1/1.jpg',
    'ana/loose.jpg',
    'ben/habit-9/2026-12-01-1.jpg',
    // A name that only starts like hers.
    'anabel/habit-3/2026-12-01-1.jpg',
  ]);
  assert.equal(await purgeFolder(storage, 'ana'), 5);
  assert.deepEqual([...files].sort(), [
    'anabel/habit-3/2026-12-01-1.jpg',
    'ben/habit-9/2026-12-01-1.jpg',
  ]);
});

test('a folder with more files than one listing holds is emptied all the same', async () => {
  const many = Array.from({ length: 250 }, (_, i) => `ana/habit-1/${i}.jpg`);
  const { storage, files, calls } = bucket([...many, 'ana/habit-2/1.jpg']);
  assert.equal(await purgeFolder(storage, 'ana'), 251);
  assert.equal(files.size, 0);
  assert.ok(calls.remove >= 4);
});

test('someone with no photos has nothing deleted', async () => {
  const { storage, calls } = bucket(['ben/habit-9/1.jpg']);
  assert.equal(await purgeFolder(storage, 'ana'), 0);
  assert.equal(calls.remove, 0);
});

test('files that will not go away end the purge with an error, not an endless loop', async () => {
  // This stand-in says it deleted the file but keeps it.
  const { storage, calls } = bucket(['ana/habit-1/1.jpg'], { stuck: true });
  await assert.rejects(purgeFolder(storage, 'ana'), /Could not empty ana\/habit-1/);
  assert.ok(calls.list < 10);
});

test('a folder that lists as non-empty but holds nothing to delete is an error too', async () => {
  const hollow: Folder = {
    list: async (path) => (path === 'ana' ? [{ name: 'ghost', id: null }] : []),
    remove: async () => {},
  };
  await assert.rejects(purgeFolder(hollow, 'ana'), /Could not empty ana/);
});
