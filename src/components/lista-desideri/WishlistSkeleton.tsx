import { IconButton } from "@/components/ui/IconButton/IconButton";
import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { it } from "./messages/it";

/**
 * The shape of the list of a child while it loads (spec §5): on the phone the
 * circle of 56 with two bars, then the three pills, «Idee regalo» (real, with
 * the + inactive) and five rows with a round icon. On a computer the head is
 * not there. Same in the server `loading.tsx` and while the browser reads.
 */
export function WishlistSkeleton({ computer = false }: { computer?: boolean }) {
  return (
    <>
      {computer ? null : (
        <div className="lista-desideri__scheletro-testa" aria-hidden="true">
          <Skeleton shape="cerchio" />
          <div className="lista-desideri__scheletro-nome">
            <Skeleton shape="testo-corto" />
            <Skeleton shape="testo" />
          </div>
        </div>
      )}
      <div className="lista-desideri__pillole" aria-hidden="true">
        <div className="lista-desideri__scheletro-pillole">
          <Skeleton shape="bottone" />
          <Skeleton shape="bottone" />
          <Skeleton shape="bottone" />
        </div>
      </div>
      <div className="titolo-gruppo lista-desideri__idee">
        <h2 className="titolo-gruppo__titolo">{it.ideasTitle}</h2>
        <IconButton
          icon="plus"
          className={computer ? "btn-icona--filo" : "btn-icona--pieno"}
          aria-label={it.addInactive}
          aria-disabled
        />
      </div>
      <SkeletonGroup
        label={it.loading}
        className="liste-desideri__scheletro lista-desideri__scheletro-righe"
      >
        {Array.from({ length: 5 }, (_, index) => (
          <div className="liste-desideri__scheletro-riga" key={index}>
            <Skeleton shape="cerchio" />
            <div className="liste-desideri__scheletro-testi">
              <Skeleton shape="testo-corto" />
              <Skeleton shape="testo" />
            </div>
          </div>
        ))}
      </SkeletonGroup>
    </>
  );
}
