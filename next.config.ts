import type { NextConfig } from "next";
import { getLocalIPv4s } from "./scripts/localIp.mjs";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Permite abrir el servidor de desarrollo desde el móvil por la IP local (HMR y recursos de dev).
  allowedDevOrigins: getLocalIPv4s(),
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
