/**
 * Link to the privacy notice, last child of `main` in every state of the
 * public page (#702). Opens in a new tab, on the section for whoever gives a
 * present (#147 CA-11), so the list stays open; `/privacy` never receives the
 * code (no parameters, no referrer).
 */
export function PrivacyLink() {
  return (
    <p>
      <a
        className="btn-link btn-link--secondario"
        href="/privacy#chi-regala"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Informativa sulla privacy, si apre in una nuova scheda"
      >
        Informativa sulla privacy
      </a>
    </p>
  );
}
