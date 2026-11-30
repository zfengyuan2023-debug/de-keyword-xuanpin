import { mkdir, readdir, readFile, rename, writeFile } from "fs/promises"
import { existsSync } from "fs"
import path from "path"
import { ingestIntoCatalog, toCatalogFile } from "./catalog-session"
import { applyDecision, mergeDecisionMaps, parseDecision } from "./decisions"
import { isKeywordId } from "./identity"
import type {
  CatalogFile,
  Decision,
  DecisionPatch,
  DecisionsFile,
  IngestMode,
  IngestSummary,
} from "./types"

function emptyCatalog(): CatalogFile {
  return { version: 1, updated_at: null, snapshot_date: null, first_seen: {}, items: [] }
}

function emptyDecisions(): DecisionsFile {
  return { version: 1, decisions: {} }
}

async function atomicWrite(file: string, value: unknown) {
  await mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8")
  await rename(tmp, file)
}

async function readJsonFile<T>(file: string, fallback: T, label: string): Promise<T> {
  if (!existsSync(file)) return fallback
  const text = await readFile(file, "utf8")
  if (!text.trim()) return fallback
  try {
    return JSON.parse(text) as T
  } catch {
    throw new Error(`${label} 不是合法 JSON，已停止写入以免覆盖原文件`)
  }
}

export type KeywordStore = ReturnType<typeof createStore>

export function createStore(root = path.join(process.cwd(), "data")) {
  const catalogPath = path.join(root, "keywords.json")
  const decisionsPath = path.join(root, "decisions.json")
  const seedPath = path.join(root, "seed", "seed-keywords-20261130.json")
  const inboxPath = path.join(root, "inbox")
  let queue: Promise<unknown> = Promise.resolve()

  function withLock<T>(fn: () => Promise<T>): Promise<T> {
    const run = queue.then(fn, fn)
    queue = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  async function readCatalog(): Promise<CatalogFile> {
    const file = await readJsonFile(catalogPath, emptyCatalog(), "词库")
    if (!file || file.version !== 1 || !Array.isArray(file.items)) {
      throw new Error("词库文件结构无法识别，已停止写入")
    }
    if (!file.first_seen || typeof file.first_seen !== "object") file.first_seen = {}
    return file
  }

  async function readDecisions(): Promise<DecisionsFile> {
    const file = await readJsonFile(decisionsPath, emptyDecisions(), "决定")
    if (!file || file.version !== 1 || !file.decisions || typeof file.decisions !== "object") {
      throw new Error("决定文件结构无法识别，已停止写入")
    }
    return file
  }

  async function ingestDataUnlocked(
    data: unknown,
    options: { filename?: string; mode: IngestMode },
  ): Promise<IngestSummary> {
    const catalog = await readCatalog()
    const result = ingestIntoCatalog(catalog, data, options)
    const next = toCatalogFile(catalog, result.snapshot, new Date().toISOString())
    await atomicWrite(catalogPath, next)
    return result.summary
  }

  async function ingestFileUnlocked(file: string, mode: IngestMode): Promise<IngestSummary> {
    const text = await readFile(file, "utf8")
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch {
      throw new Error(`${path.basename(file)} 不是合法 JSON，词库未改动`)
    }
    return ingestDataUnlocked(data, { filename: path.basename(file), mode })
  }

  async function ensureReadyUnlocked() {
    await mkdir(path.join(root, "seed"), { recursive: true })
    await mkdir(inboxPath, { recursive: true })
    if (!existsSync(catalogPath)) await atomicWrite(catalogPath, emptyCatalog())
    if (!existsSync(decisionsPath)) await atomicWrite(decisionsPath, emptyDecisions())
    const catalog = await readCatalog()
    if (catalog.items.length === 0 && existsSync(seedPath)) {
      await ingestFileUnlocked(seedPath, "upsert")
    }
  }

  return {
    root,
    ensureReady() {
      return withLock(() => ensureReadyUnlocked())
    },
    async getBoard() {
      return withLock(async () => {
        await ensureReadyUnlocked()
        const catalog = await readCatalog()
        const decisions = await readDecisions()
        return { catalog, decisions }
      })
    },
    ingestData(data: unknown, options: { filename?: string; mode?: IngestMode }) {
      return withLock(async () => {
        await ensureReadyUnlocked()
        return ingestDataUnlocked(data, { filename: options.filename, mode: options.mode ?? "upsert" })
      })
    },
    ingestFile(file: string, mode: IngestMode = "upsert") {
      return withLock(async () => {
        await ensureReadyUnlocked()
        return ingestFileUnlocked(file, mode)
      })
    },
    ingestInbox(mode: IngestMode = "upsert") {
      return withLock(async () => {
        await ensureReadyUnlocked()
        const names = (await readdir(inboxPath))
          .filter((name) => name.endsWith(".json"))
          .sort((a, b) => a.localeCompare(b, "en"))
        if (names.length === 0) {
          throw new Error("data/inbox 里没有 JSON 文件")
        }
        const summaries: IngestSummary[] = []
        for (const name of names) {
          summaries.push(await ingestFileUnlocked(path.join(inboxPath, name), mode))
        }
        return summaries
      })
    },
    patchDecision(id: string, patch: DecisionPatch) {
      return withLock(async () => {
        await ensureReadyUnlocked()
        if (!isKeywordId(id)) throw new Error("关键词编号无效")
        if (patch.decision != null && patch.decision !== "do" && patch.decision !== "skip") {
          throw new Error("决定只能是做、不做或清空")
        }
        const file = await readDecisions()
        const next = applyDecision(file.decisions[id], patch, new Date().toISOString())
        file.decisions[id] = next
        await atomicWrite(decisionsPath, file)
        return next
      })
    },
    batchPatch(ids: string[], patch: DecisionPatch) {
      return withLock(async () => {
        await ensureReadyUnlocked()
        const file = await readDecisions()
        const now = new Date().toISOString()
        const changed: Record<string, Decision> = {}
        for (const id of ids) {
          if (!isKeywordId(id)) continue
          const next = applyDecision(file.decisions[id], patch, now)
          file.decisions[id] = next
          changed[id] = next
        }
        await atomicWrite(decisionsPath, file)
        return changed
      })
    },
    syncDecisions(incoming: unknown) {
      return withLock(async () => {
        await ensureReadyUnlocked()
        const file = await readDecisions()
        const parsed: Record<string, Decision> = {}
        const now = new Date().toISOString()
        if (!incoming || typeof incoming !== "object") {
          throw new Error("同步数据无法识别")
        }
        for (const [id, value] of Object.entries(incoming as Record<string, unknown>)) {
          if (!isKeywordId(id)) continue
          const decision = parseDecision(value, now)
          if (decision) parsed[id] = decision
        }
        const merged = mergeDecisionMaps(file.decisions, parsed, "merge")
        const next = { version: 1 as const, decisions: merged.decisions }
        await atomicWrite(decisionsPath, next)
        return { imported: merged.imported, decisions: next.decisions }
      })
    },
    importDecisions(payload: unknown, mode: "merge" | "replace") {
      return withLock(async () => {
        await ensureReadyUnlocked()
        const source =
          payload && typeof payload === "object" && "decisions" in payload
            ? (payload as { decisions: unknown }).decisions
            : payload
        if (!source || typeof source !== "object" || Array.isArray(source)) {
          throw new Error("导入文件需要是决定映射，或包含 decisions 字段")
        }
        const now = new Date().toISOString()
        const parsed: Record<string, Decision> = {}
        for (const [id, value] of Object.entries(source as Record<string, unknown>)) {
          if (!isKeywordId(id)) continue
          const decision = parseDecision(value, now)
          if (decision) parsed[id] = decision
        }
        const file = await readDecisions()
        const merged = mergeDecisionMaps(file.decisions, parsed, mode)
        const next = { version: 1 as const, decisions: merged.decisions }
        await atomicWrite(decisionsPath, next)
        return { imported: merged.imported, decisions: next.decisions }
      })
    },
    async exportDecisions() {
      return withLock(async () => {
        await ensureReadyUnlocked()
        const file = await readDecisions()
        return {
          version: 1 as const,
          exported_at: new Date().toISOString(),
          decisions: file.decisions,
        }
      })
    },
  }
}

export const store = createStore()
