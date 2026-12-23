// Version of the app for «Informazioni» (#672) and the splash (#507). A
// constant, not an import of package.json: the splash is in the bundle of every
// page, and an import of a JSON file there ships the whole file (CA-17 of
// `aspetto-pezzi`). Change it together with the `version` of package.json: CA-16
// of the same spec fails if the two differ.
export const APP_VERSION: string = "0.1.0";
