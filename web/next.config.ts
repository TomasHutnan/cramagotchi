import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components off: every page reads SQLite or topic files per request. See docs/DECISIONS.md.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
