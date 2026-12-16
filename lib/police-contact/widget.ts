import { isPolicePath } from "./paths";

/** The feedback widget is a third party: it stays off the police-contact pages. */
export const widgetAllowed = (pathname: string): boolean => !isPolicePath(pathname);
