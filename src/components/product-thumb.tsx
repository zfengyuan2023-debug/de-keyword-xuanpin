"use client"

import { useEffect, useState } from "react"
import { cn } from "cn"

type Phase = "empty" | "loading" | "ready" | "failed"

export function ProductThumb({
  url,
  alt,
  className,
}: {
  url: string | null
  alt: string
  className?: string
}) {
  const [phase, setPhase] = useState<Phase>(url ? "loading" : "empty")

  useEffect(() => {
    if (!url) {
      setPhase("empty")
      return
    }
    let cancelled = false
    setPhase("loading")
    const probe = new Image()
    const succeed = () => {
      if (!cancelled) setPhase("ready")
    }
    const fail = () => {
      if (!cancelled) setPhase("failed")
    }
    probe.onload = succeed
    probe.onerror = fail
    probe.src = url
    if (probe.complete) {
      if (probe.naturalWidth > 0) succeed()
      else fail()
    }
    return () => {
      cancelled = true
      probe.onload = null
      probe.onerror = null
    }
  }, [url])

  return (
    <div
      className={cn(
        "flex items-center justify-center overflow-hidden rounded-md border border-dashed border-stone-300 bg-stone-100",
        className,
      )}
    >
      {phase === "ready" && url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={alt} className="h-full w-full bg-white object-contain" />
      ) : (
        <div
          role="img"
          aria-label={phase === "loading" ? "图片加载中" : "暂无图片"}
          className="flex h-full w-full items-center justify-center px-2 text-center text-[11px] text-stone-500"
        >
          {phase === "loading" ? "图片加载中" : "暂无图片"}
        </div>
      )}
    </div>
  )
}
