import { it } from "@/components/membri/messages/it";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";

/** Shown inside the frame while the page of a member loads: circle, two bars, three rows. */
export default function Loading() {
  return (
    <main id="contenuto" tabIndex={-1} className="pagina pagina--membro">
      <SkeletonGroup label={it.loading} className="membro membro__scheletro">
        <div className="testa-persona">
          <Skeleton shape="cerchio" />
          <div className="testa-persona__testi">
            <Skeleton shape="titolo" />
            <Skeleton shape="testo-corto" />
          </div>
        </div>
        <Skeleton shape="riga" />
        <Skeleton shape="riga" />
        <Skeleton shape="riga" />
      </SkeletonGroup>
    </main>
  );
}
