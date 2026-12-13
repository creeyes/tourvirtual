import { Suspense } from "react";
import { PageSkeleton, UnderConstruction } from "@/components/shared/UnderConstruction";

export default function EditorPage({ params }: PageProps<"/editor/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UnderConstruction params={params} view="editor" />
    </Suspense>
  );
}
