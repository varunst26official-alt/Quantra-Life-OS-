import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import { createLocalChatStore } from './local-chat-store.mjs';

const createdDirectories = [];

async function makeDirectory() {
  const directory = await mkdtemp(path.join(process.cwd(), '.local-chat-store-test-'));
  createdDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(createdDirectories.splice(0).map((directory) =>
    rm(directory, { recursive: true, force: true })));
});

function conversation(id = randomUUID(), title = 'Local conversation') {
  return {
    id,
    title,
    messages: [
      { role: 'user', content: 'Hello', prompt: 'Say hello', context: { source: 'local' } },
      { role: 'assistant', content: 'Hi there', folderName: 'notes', activity: [{ type: 'reply' }] },
    ],
  };
}

test('persists conversations across store instances', async () => {
  const directory = await makeDirectory();
  const expected = conversation();

  await createLocalChatStore({ directory }).save(expected);

  const restartedStore = createLocalChatStore({ directory });
  assert.deepEqual(await restartedStore.get(expected.id), expected);
  assert.deepEqual(await restartedStore.list(), [expected]);
});

test('supports create, update, list, get, and delete operations', async () => {
  const store = createLocalChatStore({ directory: await makeDirectory() });
  const first = conversation();
  const second = conversation();

  assert.equal(await store.get(first.id), null);
  assert.equal(await store.delete(first.id), false);
  assert.deepEqual(await store.save(first), first);
  await store.save(second);
  assert.deepEqual(await store.list(), [first, second].sort((a, b) => a.id.localeCompare(b.id)));

  const updated = { ...first, title: 'Updated title' };
  await store.save(updated);
  assert.deepEqual(await store.get(first.id), updated);
  assert.equal(await store.delete(first.id), true);
  assert.equal(await store.delete(first.id), false);
  assert.deepEqual(await store.list(), [second]);
});

test('rejects invalid and traversal-shaped IDs before using them as paths', async () => {
  const store = createLocalChatStore({ directory: await makeDirectory() });
  for (const id of ['../outside', '..\\outside', 'not-a-uuid', '']) {
    await assert.rejects(store.get(id), { code: 'INVALID_ID' });
    await assert.rejects(store.delete(id), { code: 'INVALID_ID' });
  }
  await assert.rejects(store.save({ ...conversation(), id: '../outside' }), {
    code: 'INVALID_ID',
  });
});

test('rejects malformed, schema-invalid, and oversized persisted records explicitly', async () => {
  const directory = await makeDirectory();
  const store = createLocalChatStore({ directory });
  const malformedId = randomUUID();
  const oversizedId = randomUUID();

  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, `${malformedId}.json`), '{not valid json');
  await assert.rejects(store.get(malformedId), { code: 'CORRUPT_RECORD' });

  await writeFile(path.join(directory, `${malformedId}.json`), JSON.stringify({
    id: malformedId,
    title: 'Invalid',
    messages: [{ role: 'assistant', content: 'ok', apiKey: 'not persisted' }],
  }));
  await assert.rejects(store.list(), { code: 'CORRUPT_RECORD' });

  await writeFile(path.join(directory, `${oversizedId}.json`), ' '.repeat(1024 * 1024 + 1));
  await assert.rejects(store.get(oversizedId), { code: 'RECORD_TOO_LARGE' });

  await assert.rejects(store.save({
    ...conversation(),
    messages: [{ role: 'user', content: 'x', context: 'x'.repeat(1024 * 1024) }],
  }), { code: 'RECORD_TOO_LARGE' });
});

test('rejects credential fields and unknown conversation properties', async () => {
  const store = createLocalChatStore({ directory: await makeDirectory() });
  const withCredential = conversation();
  withCredential.messages[0].context = { nested: { access_token: 'secret' } };
  await assert.rejects(store.save(withCredential), { code: 'INVALID_CONVERSATION' });

  const withExtraProperty = { ...conversation(), projectFile: 'contents' };
  await assert.rejects(store.save(withExtraProperty), { code: 'INVALID_CONVERSATION' });
});

test('ignores a stale temp beside a committed record and reports an uncommitted first write', async () => {
  const directory = await makeDirectory();
  const store = createLocalChatStore({ directory });
  const existing = conversation();
  const pending = conversation();

  await store.save(existing);
  await writeFile(path.join(directory, `${existing.id}.json.interrupted.tmp`), 'partial');
  assert.deepEqual(await store.list(), [existing]);

  await writeFile(path.join(directory, `${pending.id}.json.interrupted.tmp`), 'partial');
  await assert.rejects(store.list(), { code: 'STORE_INTERRUPTED' });

  await rm(path.join(directory, `${pending.id}.json.interrupted.tmp`));
  await store.save(pending);
  assert.equal((await store.get(pending.id)).id, pending.id);
});
