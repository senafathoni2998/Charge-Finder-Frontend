/**
 * An address in this app that a link says to go on to, or the map when it is not one.
 * Whoever makes the link must not be able to send people to another website.
 */
export const safeNextPath = (next: string | null): string => {
  if (
    !next ||
    !next.startsWith("/") ||
    // Browsers read "//evil.com" and "/\evil.com" as another website.
    next.startsWith("//") ||
    next.startsWith("/\\") ||
    next.startsWith("/login") ||
    next.startsWith("/signup")
  )
    return "/";
  return next;
};
