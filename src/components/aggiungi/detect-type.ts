/**
 * The kinds of things the address (`?tipo=`) and the search can ask the Add
 * sheet for. «impegno» opens the sheet «Nuovo impegno»; the other three stay in
 * the old sheet until A7, A8 and A9 move them. The sheet no longer works out
 * the type from what is written (A2, #535).
 */
export type AddType = "impegno" | "da-fare" | "spesa" | "scadenza";
