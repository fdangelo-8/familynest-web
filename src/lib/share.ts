export type ShareOutcome = "shared" | "aborted" | "copied" | "failed";

/**
 * Opens the mail program of the device with a message already written (subject
 * and text; no recipient). Writing a mail has a native equivalent too.
 */
export function openMail(subject: string, body: string): void {
  const link = document.createElement("a");
  link.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  document.body.append(link);
  link.click();
  link.remove();
}

/**
 * Opens the system share sheet with the link only (no title, no text). If the
 * browser cannot share, or fails for a reason other than the user closing the
 * sheet, copies the link instead. Closing the sheet is not an error.
 * Sharing has a native equivalent in the apps, so it lives in `src/lib/`.
 */
export async function shareOrCopy(url: string): Promise<ShareOutcome> {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ url });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return "aborted";
      }
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}
