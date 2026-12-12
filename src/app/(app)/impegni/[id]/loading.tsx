import { DetailSkeleton } from "@/components/impegni/DetailSkeleton";

/** The shape of the detail, while the page opens. */
export default function Loading() {
  return (
    <main
      id="contenuto"
      tabIndex={-1}
      className="pagina pagina--impegno pagina-desktop pagina-desktop--centrata"
    >
      <DetailSkeleton />
    </main>
  );
}
