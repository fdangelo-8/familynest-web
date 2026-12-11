/**
 * Key in sessionStorage that the old page of an invited adult used to put the
 * focus on the invitation row once. The invitation now lives on «Il tuo Nest»
 * and nothing writes or reads it; the key stays because the check of the
 * technical identifiers (`brand-static`, §3 of the name specification) lists
 * this file. A later cleanup of that list can delete both.
 */
export const FOCUS_INVITE_KEY = "familynest:focus-invite";
