import type { Metadata, Viewport } from "next"
import { Nunito } from "next/font/google"
import type { ReactNode } from "react"
import { FloatingInferenceMonitor } from "@/components/InferenceMonitor"
import { SiteHeader } from "@/components/SiteHeader"
import "./globals.css"

const nunito = Nunito({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
})

export const metadata: Metadata = {
  title: "FlowSense AR",
  description:
    "See what you have. Know what to do. Plan → Sense → Adapt → Execute → QC powered by on-device and cloud AI.",
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={nunito.className}>
      <body className="bg-[#0b1310] text-[#effaf5] antialiased">
        <SiteHeader />
        <main className="mx-auto max-w-6xl px-4 py-5 pb-24 sm:px-6 sm:py-8">{children}</main>
        <FloatingInferenceMonitor />
      </body>
    </html>
  )
}
