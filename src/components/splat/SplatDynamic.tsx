"use client";

import dynamic from "next/dynamic";

function Loading3D() {
  return (
    <div className="grid size-full min-h-64 place-items-center bg-slate-900 text-sm text-slate-300">
      Preparando motor 3D…
    </div>
  );
}

/** Three.js y @sparkjsdev/spark solo en el cliente (sin SSR). */
export const DynamicSplatViewer = dynamic(() => import("./SplatViewer"), { ssr: false, loading: Loading3D });
export const DynamicSplatPreview = dynamic(() => import("./SplatPreview"), { ssr: false, loading: Loading3D });
