import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Daybeat: household lifestyle",
    short_name: "Daybeat",
    description: "Track health, food, routines and household life together.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fbfbfa",
    theme_color: "#1f7a63",
    // Matches the logo: home + flame (the two of you) + heart.
    categories: ["health", "lifestyle", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      // Status bar and other one-colour places: the mark in white on transparent (a full icon shows as a white box).
      { src: "/icons/badge-96.png", sizes: "96x96", type: "image/png", purpose: "monochrome" },
    ],
    // Android: share Zomato/Swiggy menu screenshots straight into Daybeat.
    share_target: {
      action: "/dining/share",
      method: "POST",
      enctype: "multipart/form-data",
      params: { title: "title", text: "text", files: [{ name: "photos", accept: ["image/*"] }] },
    },
    // Long-press the app icon: the things logged most, one tap each.
    shortcuts: [
      { name: "Just say it", short_name: "Say it", description: "Log anything by voice", url: "/log?say=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "+250 ml water", short_name: "Water", description: "Log a glass of water", url: "/quick/water", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Log food", short_name: "Food", description: "Search, describe or photograph a meal", url: "/food?add=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Today's medicines", short_name: "Medicines", description: "Take today's doses", url: "/medicines", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Weigh in", short_name: "Weight", description: "Log your weight", url: "/body#log", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
