"use client"

import { ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Decision, DecisionValue } from "@/lib/types"
import { cn } from "cn"

export function DecisionActions({
  decision,
  amazonUrl,
  onViewed,
  onDecision,
  onAmazon,
}: {
  decision: Decision | undefined
  amazonUrl: string
  onViewed: (viewed: boolean) => void
  onDecision: (decision: DecisionValue | null) => void
  onAmazon: () => void
}) {
  const viewed = decision?.viewed === true
  const tag = decision?.decision ?? null
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button
        type="button"
        size="sm"
        variant={tag === "do" ? "default" : "outline"}
        className={cn(tag === "do" && "bg-emerald-700 text-white hover:bg-emerald-800")}
        aria-pressed={tag === "do"}
        onClick={() => onDecision(tag === "do" ? null : "do")}
      >
        做
      </Button>
      <Button
        type="button"
        size="sm"
        variant={tag === "skip" ? "destructive" : "outline"}
        aria-pressed={tag === "skip"}
        onClick={() => onDecision(tag === "skip" ? null : "skip")}
      >
        不做
      </Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => onViewed(!viewed)}>
        {viewed ? "标为未查看" : "标为已查看"}
      </Button>
      <Button size="sm" variant="outline" asChild>
        <a href={amazonUrl} target="_blank" rel="noreferrer" onClick={onAmazon}>
          亚马逊搜索
          <ExternalLink aria-hidden />
        </a>
      </Button>
    </div>
  )
}
