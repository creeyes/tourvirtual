import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PhotoEditor } from "@/components/photo/PhotoEditor";
import { PageSkeleton, UnderConstruction } from "@/components/shared/UnderConstruction";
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
  return <UnderConstruction params={params} view="editor" />;
}

export default function EditorPage({ params }: PageProps<"/editor/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EditorContent params={params} />
    </Suspense>
  );
}
