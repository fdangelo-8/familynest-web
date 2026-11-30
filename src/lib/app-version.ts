// Version of the app for «Informazioni» (#672). Only the `version` field of
// package.json is imported, so nothing else of the file can reach a bundle.
import { version } from "../../package.json";

export const APP_VERSION: string = version;
