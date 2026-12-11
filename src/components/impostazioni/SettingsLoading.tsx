import { Skeleton, SkeletonGroup } from "@/components/ui/Skeleton/Skeleton";
import { it } from "./messages/it";

/**
 * The loading of a settings page: the title and the sentence are fixed texts
 * and show at once; where the rows come, `rows` shapes with a circle and two
 * bars. `withIntro` adds the line under the title.
 */
export function SettingsLoading({
  title,
  rows,
  intro,
  hiddenTitle,
}: {
  title: string;
  rows: number;
  intro?: string;
  hiddenTitle?: boolean;
}) {
  return (
    <>
      <h1
        className={
          hiddenTitle
            ? "impostazioni__titolo impostazioni__titolo--indice"
            : "impostazioni__titolo"
        }
      >
        {title}
      </h1>
      {intro ? <p className="impostazioni__frase">{intro}</p> : null}
      <SkeletonGroup label={it.loading} className="impostazioni__scheletro">
        {Array.from({ length: rows }, (_, index) => (
          <div className="impostazioni__scheletro-riga" key={index}>
            <Skeleton shape="cerchio" />
            <div className="impostazioni__scheletro-testi">
              <Skeleton shape="testo-corto" />
              <Skeleton shape="testo" />
            </div>
          </div>
        ))}
      </SkeletonGroup>
    </>
  );
}
