import { ArHudScanner } from "@/components/ArHudScanner"

export default function ScanPage() {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Market Scanner</h1>
        <p className="text-sm text-zinc-300">
          Point your camera at supported ingredients to scan.
        </p>
      </div>
      <ArHudScanner />
    </>
  )
}
