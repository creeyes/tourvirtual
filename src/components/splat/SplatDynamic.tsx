"use client";

import dynamic from "next/dynamic";

function Loading3D() {
  return (
    <div className="grid h-dvh place-items-center bg-white text-sm text-slate-500">
      Preparando motor 3D…
    </div>
  );
}

/** Carga de Three.js y @sparkjsdev/spark exclusivamente en el cliente (sin SSR). */
export const DynamicSplatEditor = dynamic(() => import("./SplatEditor"), {
  ssr: false,
  loading: Loading3D,
});

export const DynamicSplatViewer = dynamic(() => import("./SplatViewer"), {
  ssr: false,
  loading: Loading3D,
});
