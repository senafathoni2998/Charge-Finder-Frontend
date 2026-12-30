/**
 * For whoever counts the visits: which page it was, and no more. What comes after the ? can
 * be the place on the map, and what comes after the # the code from an email about a
 * forgotten password.
 */
export const onlyThePage = <T extends { url: string }>(event: T): T => ({
  ...event,
  url: event.url.split(/[?#]/)[0],
});
