import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PhotoViewer } from "@/components/photo/PhotoViewer";
import { DynamicSplatViewer } from "@/components/splat/SplatDynamic";
import { slugParamSchema } from "@/lib/schemas";
import { getTour } from "@/lib/tours";

async function ViewerContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!slugParamSchema.safeParse(slug).success) notFound();
  const tour = await getTour(slug);
  if (!tour) notFound();

  return tour.mode === "SPLAT" ? <DynamicSplatViewer tour={tour} /> : <PhotoViewer tour={tour} />;
}

export default function TourViewerPage({ params }: PageProps<"/tour/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-24 h-6 w-48 animate-pulse rounded bg-slate-100" />}>
      <ViewerContent params={params} />
    </Suspense>
  );
}
