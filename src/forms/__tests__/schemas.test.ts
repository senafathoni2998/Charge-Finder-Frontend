import { expect, it, vi } from 'vitest';
import { loginSchema } from '../schemas';

// zod tries it to be faster. The browser reports every try, and the reports that matter
// would drown in it.
it('never makes code out of text, which the headers in vercel.json forbid', () => {
    const make = vi.spyOn(globalThis, 'Function');
    expect(loginSchema.safeParse({ email: 'a@b.test', password: 'secret1' }).success).toBe(true);
    expect(make).not.toHaveBeenCalled();
});
