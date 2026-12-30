export type ProfileLoaderData = {
  user: {
    name?: string | null;
    email?: string | null;
    region?: string | null;
    role?: string | null;
    image?: string | null;
    /** False for whoever only signs in with Google. */
    hasPassword?: boolean;
    hasGoogle?: boolean;
  } | null;
};
