import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PhotoEditor } from "@/components/photo/PhotoEditor";
import { PageSkeleton } from "@/components/shared/UnderConstruction";
import { DynamicSplatEditor } from "@/components/splat/SplatDynamic";
import { slugParamSchema } from "@/lib/schemas";
import { getTour } from "@/lib/tours";

async function EditorContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!slugParamSchema.safeParse(slug).success) notFound();
  const tour = await getTour(slug);
  if (!tour) notFound();

  if (tour.mode === "PHOTOS") {
    return <PhotoEditor initialTour={tour} />;
  }
  return <DynamicSplatEditor initialTour={tour} />;
}

export default function EditorPage({ params }: PageProps<"/editor/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditorContent params={params} />
    </Suspense>
  );
}
