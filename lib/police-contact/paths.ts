/** /stopped and /rights, with or without a language: the pages that leave no trace. */
export const isPolicePath = (pathname: string): boolean => /^\/(?:[a-z]{2}\/)?(?:stopped|rights)\/?$/.test(pathname);
