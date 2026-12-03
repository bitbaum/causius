/**
 * The limits the intake page and the analysis route must agree on, in a file
 * with no imports so the browser bundle can read them without pulling in the
 * model client.
 */
export const MAX_TEXT = 30_000;
/** A letter is rarely longer; more pages than this is a file, not a letter. */
export const MAX_PAGES = 4;
/** Base64 length of roughly 3 MB. The browser shrinks a photo well below this. */
export const MAX_IMAGE_B64 = 4_200_000;
/** A PDF letter, uploaded to be read for its text. Same ceiling as a matter document. */
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
/**
 * A letter is rarely more than a few pages, but a PDF often carries its
 * enclosures (a payment slip, a form, a notice of rights). Ten pages covers
 * that; beyond it the file is a case bundle, and MAX_TEXT would cut it anyway.
 */
export const MAX_PDF_PAGES = 10;
