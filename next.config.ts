import type { NextConfig } from "next";

/** Builds plain files that any static host can serve, GitHub Pages included. */
const config: NextConfig = {
  output: "export",
  // GitHub Pages serves a project at /<repository>. Empty for local work.
  basePath: process.env.BASE_PATH ?? "",
  env: { NEXT_PUBLIC_BASE_PATH: process.env.BASE_PATH ?? "" },
  devIndicators: false,
};

export default config;
