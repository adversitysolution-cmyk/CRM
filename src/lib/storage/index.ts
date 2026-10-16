import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { randomBytes } from "node:crypto"

/**
 * Where uploaded files live. The rest of the app only talks to this small interface, so moving from a
 * folder on the server to a cloud bucket later means writing one more class here and nothing else.
 */
export interface FileStorage {
  put(key: string, bytes: Buffer): Promise<void>
  get(key: string): Promise<Buffer | null>
  remove(key: string): Promise<void>
}

// Keys are made by us (`<organizationId>/<random>.webp`), but they are checked anyway so a bad key can never leave the storage folder.
const KEY_PATTERN = /^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/

export function assertValidKey(key: string) {
  if (!KEY_PATTERN.test(key) || key.includes("..")) throw new Error("Invalid storage key")
}

export class LocalDiskStorage implements FileStorage {
  constructor(private readonly root: string) {}

  private pathFor(key: string) {
    assertValidKey(key)
    return path.join(this.root, key)
  }

  async put(key: string, bytes: Buffer) {
    const target = this.pathFor(key)
    await mkdir(path.dirname(target), { recursive: true })
    // Write beside the final name, then rename, so a reader never sees half a file.
    const temp = `${target}.${randomBytes(6).toString("hex")}.tmp`
    try {
      await writeFile(temp, bytes)
      await rename(temp, target)
    } catch (error) {
      await rm(temp, { force: true })
      throw error
    }
  }

  async get(key: string) {
    try {
      return await readFile(this.pathFor(key))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
      throw error
    }
  }

  async remove(key: string) {
    await rm(this.pathFor(key), { force: true })
  }
}

let instance: FileStorage | null = null

export function getStorage(): FileStorage {
  instance ??= new LocalDiskStorage(path.resolve(process.env.STORAGE_DIR || ".data/uploads"))
  return instance
}

/** Tests swap the storage for a temporary folder. */
export function setStorageForTests(storage: FileStorage | null) {
  instance = storage
}
