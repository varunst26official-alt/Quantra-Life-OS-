import { randomBytes } from 'node:crypto';
import { open, mkdir, readdir, readFile, rename, rm, stat, lstat, unlink } from 'node:fs/promises';
import path from 'node:path';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECORD_NAME_PATTERN = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json$/i;
const TEMP_NAME_PATTERN = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.json\.[a-z0-9-]+\.tmp$/i;
const MAX_RECORD_BYTES = 1024 * 1024;
const MAX_MESSAGES = 500;
const MAX_TITLE_LENGTH = 300;
const MAX_TEXT_LENGTH = 256 * 1024;
const MAX_CONTEXT_DEPTH = 12;
const MAX_CONTEXT_NODES = 10_000;
const FORBIDDEN_KEY_PATTERN = /(?:api.?key|access.?token|auth(?:orization)?|credential|password|secret)/i;

export class LocalChatStoreError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'LocalChatStoreError';
    this.code = code;
  }
}

function fail(code, message, cause) {
  throw new LocalChatStoreError(code, message, cause ? { cause } : undefined);
}

function validateId(id) {
  if (typeof id !== 'string' || !UUID_PATTERN.test(id)) {
    fail('INVALID_ID', 'Chat IDs must be UUID-like values.');
  }
}

function validateJsonValue(value, label) {
  let nodeCount = 0;
  const seen = new Set();

  function visit(item, depth) {
    nodeCount += 1;
    if (nodeCount > MAX_CONTEXT_NODES || depth > MAX_CONTEXT_DEPTH) {
      fail('INVALID_CONVERSATION', `${label} exceeds the supported complexity limit.`);
    }
    if (item === null || typeof item === 'string' || typeof item === 'boolean') return;
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) fail('INVALID_CONVERSATION', `${label} contains a non-finite number.`);
      return;
    }
    if (typeof item !== 'object' || seen.has(item)) {
      fail('INVALID_CONVERSATION', `${label} must contain acyclic JSON data only.`);
    }
    seen.add(item);
    if (Array.isArray(item)) {
      for (const child of item) visit(child, depth + 1);
    } else {
      if (Object.getPrototypeOf(item) !== Object.prototype && Object.getPrototypeOf(item) !== null) {
        fail('INVALID_CONVERSATION', `${label} must contain plain JSON objects only.`);
      }
      for (const [key, child] of Object.entries(item)) {
        if (FORBIDDEN_KEY_PATTERN.test(key)) {
          fail('INVALID_CONVERSATION', `${label} must not contain credential fields.`);
        }
        visit(child, depth + 1);
      }
    }
    seen.delete(item);
  }

  visit(value, 0);
}

function validateConversation(conversation) {
  if (!conversation || typeof conversation !== 'object' || Array.isArray(conversation)) {
    fail('INVALID_CONVERSATION', 'A conversation must be an object.');
  }

  const allowedConversationKeys = new Set(['id', 'title', 'messages']);
  if (Object.keys(conversation).some((key) => !allowedConversationKeys.has(key))) {
    fail('INVALID_CONVERSATION', 'Conversations may contain only id, title, and messages.');
  }
  validateId(conversation.id);
  if (typeof conversation.title !== 'string' || conversation.title.length > MAX_TITLE_LENGTH) {
    fail('INVALID_CONVERSATION', `Conversation titles must be strings of at most ${MAX_TITLE_LENGTH} characters.`);
  }
  if (!Array.isArray(conversation.messages) || conversation.messages.length > MAX_MESSAGES) {
    fail('INVALID_CONVERSATION', `Conversations must have an array of at most ${MAX_MESSAGES} messages.`);
  }

  const allowedMessageKeys = new Set([
    'role',
    'content',
    'prompt',
    'context',
    'folderName',
    'activity',
  ]);
  for (const message of conversation.messages) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      fail('INVALID_CONVERSATION', 'Every message must be an object.');
    }
    if (Object.keys(message).some((key) => !allowedMessageKeys.has(key))) {
      fail('INVALID_CONVERSATION', 'Messages contain fields outside the supported conversation schema.');
    }
    if (typeof message.role !== 'string' || message.role.length === 0 || message.role.length > 32) {
      fail('INVALID_CONVERSATION', 'Message roles must be non-empty strings of at most 32 characters.');
    }
    if (typeof message.content !== 'string' || message.content.length > MAX_TEXT_LENGTH) {
      fail('INVALID_CONVERSATION', `Message content must be a string of at most ${MAX_TEXT_LENGTH} characters.`);
    }
    for (const field of ['prompt', 'folderName']) {
      if (message[field] !== undefined &&
          (typeof message[field] !== 'string' || message[field].length > MAX_TEXT_LENGTH)) {
        fail('INVALID_CONVERSATION', `${field} must be a string of at most ${MAX_TEXT_LENGTH} characters.`);
      }
    }
    for (const field of ['context', 'activity']) {
      if (message[field] !== undefined) validateJsonValue(message[field], `Message ${field}`);
    }
  }

  let serialized;
  try {
    serialized = JSON.stringify(conversation);
  } catch (error) {
    fail('INVALID_CONVERSATION', 'Conversation must be serializable as JSON.', error);
  }
  if (Buffer.byteLength(serialized, 'utf8') > MAX_RECORD_BYTES) {
    fail('RECORD_TOO_LARGE', `Conversation records must not exceed ${MAX_RECORD_BYTES} bytes.`);
  }
  return serialized;
}

function wrapIoError(code, message, error) {
  return new LocalChatStoreError(code, message, { cause: error });
}

async function ensureDirectory(directory) {
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const info = await stat(directory);
    if (!info.isDirectory()) fail('UNREADABLE_STORE', 'The chat store path is not a directory.');
  } catch (error) {
    if (error instanceof LocalChatStoreError) throw error;
    throw wrapIoError('UNREADABLE_STORE', 'Unable to access the local chat store directory.', error);
  }
}

async function readRecord(filePath, expectedId) {
  try {
    const info = await lstat(filePath);
    if (!info.isFile()) fail('UNREADABLE_RECORD', `Chat record ${expectedId} is not a regular file.`);
    if (info.size > MAX_RECORD_BYTES) {
      fail('RECORD_TOO_LARGE', `Chat record ${expectedId} exceeds ${MAX_RECORD_BYTES} bytes.`);
    }
    const text = await readFile(filePath, 'utf8');
    let conversation;
    try {
      conversation = JSON.parse(text);
    } catch (error) {
      throw wrapIoError('CORRUPT_RECORD', `Chat record ${expectedId} contains malformed JSON.`, error);
    }
    try {
      validateConversation(conversation);
    } catch (error) {
      throw wrapIoError(
        error.code === 'RECORD_TOO_LARGE' ? 'RECORD_TOO_LARGE' : 'CORRUPT_RECORD',
        `Chat record ${expectedId} does not match the supported schema.`,
        error,
      );
    }
    if (conversation.id.toLowerCase() !== expectedId.toLowerCase()) {
      fail('CORRUPT_RECORD', `Chat record ${expectedId} contains a mismatched ID.`);
    }
    return conversation;
  } catch (error) {
    if (error instanceof LocalChatStoreError) throw error;
    throw wrapIoError('UNREADABLE_RECORD', `Unable to read chat record ${expectedId}.`, error);
  }
}

async function writeRecord(directory, filePath, serialized, id) {
  const temporaryPath = `${filePath}.${process.pid}-${randomBytes(8).toString('hex')}.tmp`;
  let handle;
  try {
    handle = await open(temporaryPath, 'wx', 0o600);
    await handle.writeFile(serialized, 'utf8');
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename(temporaryPath, filePath);

    try {
      const directoryHandle = await open(directory, 'r');
      try {
        await directoryHandle.sync();
      } finally {
        await directoryHandle.close();
      }
    } catch (error) {
      if (!['EINVAL', 'ENOTSUP', 'EISDIR', 'EPERM', 'EBADF'].includes(error.code)) throw error;
    }
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    await rm(temporaryPath, { force: true }).catch(() => {});
    throw wrapIoError('UNWRITABLE_STORE', `Unable to persist chat ${id}.`, error);
  }
}

/**
 * Create a local-only, atomic JSON-file store for conversations.
 * Usage: const store = createLocalChatStore({ directory: './.quantrix-chats' });
 */
export function createLocalChatStore({ directory } = {}) {
  if (typeof directory !== 'string' || directory.length === 0) {
    fail('INVALID_ARGUMENT', 'A non-empty directory path is required.');
  }
  const storeDirectory = path.resolve(directory);
  let queue = Promise.resolve();

  function run(operation) {
    const result = queue.then(operation, operation);
    queue = result.catch(() => {});
    return result;
  }

  async function checkInterruptedWrites(entries) {
    const recordIds = new Set(entries.filter((name) => RECORD_NAME_PATTERN.test(name))
      .map((name) => name.match(RECORD_NAME_PATTERN)[1].toLowerCase()));
    for (const name of entries) {
      const match = name.match(TEMP_NAME_PATTERN);
      if (match && !recordIds.has(match[1].toLowerCase())) {
        fail('STORE_INTERRUPTED', `An unfinished write for chat ${match[1]} was found.`);
      }
    }
  }

  return Object.freeze({
    list() {
      return run(async () => {
        await ensureDirectory(storeDirectory);
        let entries;
        try {
          entries = await readdir(storeDirectory);
        } catch (error) {
          throw wrapIoError('UNREADABLE_STORE', 'Unable to list the local chat store.', error);
        }
        await checkInterruptedWrites(entries);
        const ids = entries
          .map((name) => name.match(RECORD_NAME_PATTERN))
          .filter(Boolean)
          .map((match) => match[1])
          .sort((left, right) => left.localeCompare(right));
        const conversations = [];
        for (const id of ids) {
          conversations.push(await readRecord(path.join(storeDirectory, `${id}.json`), id));
        }
        return conversations;
      });
    },

    get(id) {
      return run(async () => {
        validateId(id);
        await ensureDirectory(storeDirectory);
        const filePath = path.join(storeDirectory, `${id}.json`);
        try {
          await lstat(filePath);
        } catch (error) {
          if (error.code === 'ENOENT') return null;
          throw wrapIoError('UNREADABLE_RECORD', `Unable to access chat record ${id}.`, error);
        }
        return readRecord(filePath, id);
      });
    },

    save(conversation) {
      return run(async () => {
        const serialized = validateConversation(conversation);
        const saved = JSON.parse(serialized);
        await ensureDirectory(storeDirectory);
        const filePath = path.join(storeDirectory, `${saved.id}.json`);
        await writeRecord(storeDirectory, filePath, serialized, saved.id);
        return saved;
      });
    },

    delete(id) {
      return run(async () => {
        validateId(id);
        await ensureDirectory(storeDirectory);
        const filePath = path.join(storeDirectory, `${id}.json`);
        try {
          await unlink(filePath);
          return true;
        } catch (error) {
          if (error.code === 'ENOENT') return false;
          throw wrapIoError('UNWRITABLE_STORE', `Unable to delete chat record ${id}.`, error);
        }
      });
    },
  });
}
