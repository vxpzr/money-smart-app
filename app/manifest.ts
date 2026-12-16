import type { MetadataRoute } from "next"

// Lets you "Add to Home Screen" and open Money Smart full-screen like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Money Smart",
    short_name: "Money Smart",
    description: "Your private money tracker.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#111214",
    theme_color: "#111214",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  }
}
