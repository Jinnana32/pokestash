import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

const configDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // Read at runtime as the fallback when the hash table hasn't been migrated.
  outputFileTracingIncludes: {
    "/api/cards/recognition-index": ["./data/card-hash-index.json"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
    resolveAlias: {
      "tw-animate-css": path.join(
        configDir,
        "node_modules/tw-animate-css/dist/tw-animate.css",
      ),
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.pokemontcg.io",
      },
      {
        protocol: "https",
        hostname: "**.digitaloceanspaces.com",
      },
      {
        protocol: "https",
        hostname: "assets.tcgdx.net",
      },
      {
        protocol: "https",
        hostname: "**.tcgdex.net",
      },
    ],
  },
};

export default nextConfig;
