import type { Metadata } from "next"
import "@fontsource/noto-sans-sc/chinese-simplified-400.css"
import "@fontsource/noto-sans-sc/chinese-simplified-500.css"
import "@fontsource/noto-sans-sc/chinese-simplified-700.css"
import "@fontsource/noto-sans-sc/latin-400.css"
import "@fontsource/noto-sans-sc/latin-500.css"
import "@fontsource/noto-sans-sc/latin-700.css"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import "./globals.css"

export const metadata: Metadata = {
  title: "德国站关键词选品",
  description: "亚马逊德国站厨房与家居生活关键词日更审阅台。月搜索量大于 3000，商品数小于 1000。",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="top-center" />
      </body>
    </html>
  )
}
