/**
 * Where people reach whoever runs the app, or undefined when nobody filled that in.
 *
 * It ends up in the credits of the map, which are HTML, so this has to be an address and
 * nothing else.
 */
export const contactEmail = () =>
  /^[\w.+-]+@[\w.-]+$/.exec(import.meta.env.VITE_CONTACT_EMAIL?.trim() ?? "")?.[0];
