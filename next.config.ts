import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The archive is read from `data/` at request time with paths built from
  // process.cwd(). Tracing them explicitly means a serverless deployment
  // (Vercel) ships the JSON files with the functions instead of leaving the
  // reads to chance.
  outputFileTracingIncludes: {
    "/*": ["./data/**/*.json"],
  },
  experimental: {
    // Lyrics sheets can be long (some run past 30,000 characters) and the
    // editor submits a whole table in one request.
    serverActions: {
      bodySizeLimit: "8mb",
    },
  },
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
