// Emptying a person's folder in storage, kept apart from the function so it
// can be tested without a storage service.

/** One entry of a folder listing. A folder has no id; a file has one. */
export type Entry = { name: string; id: string | null };

/** The two storage calls the purge needs. */
export type Folder = {
  /** Lists what is directly inside `path`, up to `limit` entries from the start. */
  list: (path: string, limit: number) => Promise<Entry[]>;
  /** Deletes the files at `paths`. */
  remove: (paths: string[]) => Promise<void>;
};

/** How many entries are listed, and deleted, in one call. */
const PAGE = 100;
/** A person's photos sit two folders deep; anything much deeper is not ours. */
const MAX_DEPTH = 6;

/**
 * Deletes every file under `path`, however the files are spread over
 * folders, and resolves to how many were deleted. A folder disappears with
 * its last file, so each listing starts from the beginning again until
 * nothing is left.
 */
export async function purgeFolder(storage: Folder, path: string, depth = 0): Promise<number> {
  if (depth > MAX_DEPTH) throw new Error(`Storage is nested too deeply under ${path}.`);
  /** What this run already deleted here: seeing it again means it is not going away. */
  const gone = new Set<string>();
  let deleted = 0;
  for (;;) {
    const entries = await storage.list(path, PAGE);
    if (entries.length === 0) return deleted;

    const files = entries.filter((entry) => entry.id !== null).map((file) => `${path}/${file.name}`);
    const folders = entries.filter((entry) => entry.id === null);
    if (files.some((file) => gone.has(file))) throw new Error(`Could not empty ${path}.`);
    if (files.length > 0) {
      await storage.remove(files);
      files.forEach((file) => gone.add(file));
      deleted += files.length;
    }
    let emptied = 0;
    for (const folder of folders) {
      emptied += await purgeFolder(storage, `${path}/${folder.name}`, depth + 1);
    }
    deleted += emptied;
    // Entries remain, yet nothing in them could be deleted: stop instead of looping.
    if (files.length === 0 && emptied === 0) throw new Error(`Could not empty ${path}.`);
  }
}
