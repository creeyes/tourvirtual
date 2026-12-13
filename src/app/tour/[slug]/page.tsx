import { Suspense } from "react";
import { PageSkeleton, UnderConstruction } from "@/components/shared/UnderConstruction";

export default function TourViewerPage({ params }: PageProps<"/tour/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UnderConstruction params={params} view="visor" />
    </Suspense>
  );
}
