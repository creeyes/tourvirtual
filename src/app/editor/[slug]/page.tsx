import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PhotoEditor } from "@/components/photo/PhotoEditor";
import { Splat3DEditor } from "@/components/splat/Splat3DEditor";
import { slugParamSchema } from "@/lib/schemas";
import { getTour } from "@/lib/tours";

async function EditorContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!slugParamSchema.safeParse(slug).success) notFound();
  const tour = await getTour(slug);
  if (!tour) notFound();

  return tour.mode === "SPLAT" ? <Splat3DEditor initialTour={tour} /> : <PhotoEditor initialTour={tour} />;
}

export default function EditorPage({ params }: PageProps<"/editor/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto mt-24 h-6 w-48 animate-pulse rounded bg-slate-100" />}>
      <EditorContent params={params} />
    </Suspense>
  );
}
