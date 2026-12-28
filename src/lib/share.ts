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
 * Copies a text that is still being prepared (a link that must be created
 * first). Safari allows the clipboard only during the tap, so where
 * `ClipboardItem` exists the write starts at once with the promise. Returns
 * false when nothing was written: the clipboard is left as it was.
 */
export async function copyWhenReady(text: Promise<string>): Promise<boolean> {
  try {
    if (
      typeof ClipboardItem === "function" &&
      typeof navigator.clipboard.write === "function"
    ) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": text.then(
            (value) => new Blob([value], { type: "text/plain" }),
          ),
        }),
      ]);
    } else {
      await navigator.clipboard.writeText(await text);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens the system share sheet with the link only, or with `text` followed by
 * the link (A21 #554). If the browser cannot share, or fails for a reason
 * other than the user closing the sheet, copies the link (only the link)
 * instead. Closing the sheet is not an error. Sharing has a native equivalent
 * in the apps, so it lives in `src/lib/`.
 */
export async function shareOrCopy(
  url: string,
  text?: string,
): Promise<ShareOutcome> {
  if (typeof navigator.share === "function") {
    try {
      const message = text?.trim();
      await navigator.share(
        message ? { text: `${message} ${url}` } : { url },
      );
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
