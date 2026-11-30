import path from "path"
import { store } from "../src/lib/store"
import type { IngestSummary } from "../src/lib/types"

function printSummary(label: string, summary: IngestSummary) {
  console.log(
    `${label}：新增 ${summary.added}，更新 ${summary.updated}，移出词库 ${summary.removed}，跳过 ${summary.skipped_count}，当前共 ${summary.total}。数据日期 ${summary.snapshot_date}。`,
  )
  for (const row of summary.skipped_sample) {
    console.log(`  跳过 ${row.keyword ?? "（无关键词）"}：${row.reason}`)
  }
}

async function main() {
  const args = process.argv.slice(2)
  const mode = args.includes("--replace") ? "replace" : "upsert"
  const files = args.filter((arg) => !arg.startsWith("--"))
  if (files.length === 0) {
    const summaries = await store.ingestInbox(mode)
    summaries.forEach((summary, index) => printSummary(`inbox #${index + 1}`, summary))
    return
  }
  for (const file of files) {
    const summary = await store.ingestFile(path.resolve(file), mode)
    printSummary(path.basename(file), summary)
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  console.error(message)
  process.exit(1)
})
