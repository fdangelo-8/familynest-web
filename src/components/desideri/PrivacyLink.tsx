import { VisuallyHidden } from "@/components/ui/VisuallyHidden/VisuallyHidden";

/**
 * Link to the privacy notice, last child of `main` in every state of the
 * public page (#702). Opens in a new tab so the list stays open; `/privacy`
 * never receives the code (no parameters, no referrer).
 */
export function PrivacyLink() {
  return (
    <p>
      <a
        className="btn-link btn-link--secondario"
        href="/privacy"
        target="_blank"
        rel="noopener noreferrer"
      >
        Informativa sulla privacy
        <VisuallyHidden>, si apre in una nuova scheda</VisuallyHidden>
      </a>
    </p>
  );
}
