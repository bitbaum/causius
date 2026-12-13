/** The feedback widget is a third party: it stays off the police-contact pages. */
export const widgetAllowed = (pathname: string): boolean => !/^\/(?:[a-z]{2}\/)?(?:stopped|rights)\/?$/.test(pathname);
