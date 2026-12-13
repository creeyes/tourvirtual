import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PhotoViewer } from "@/components/photo/PhotoViewer";
import { PageSkeleton } from "@/components/shared/UnderConstruction";
import { DynamicSplatViewer } from "@/components/splat/SplatDynamic";
import { slugParamSchema } from "@/lib/schemas";
import { getTour } from "@/lib/tours";

async function ViewerContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!slugParamSchema.safeParse(slug).success) notFound();
  const tour = await getTour(slug);
  if (!tour) notFound();

  if (tour.mode === "PHOTOS") {
    return <PhotoViewer tour={tour} />;
  }
  return <DynamicSplatViewer tour={tour} />;
}

export default function TourViewerPage({ params }: PageProps<"/tour/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ViewerContent params={params} />
    </Suspense>
  );
}
