import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FlowSense AR",
    short_name: "FlowSense",
    description:
      "See what you have. Know what to do. Offline-first Hybrid AI workflow powered by Firebase AI Logic, Gemini Nano, and local AR vision.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b1310",
    theme_color: "#0c1712",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  }
}
