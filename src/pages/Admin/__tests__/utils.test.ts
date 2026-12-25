import { describe, it, expect, vi } from 'vitest';
import type { TFunction } from 'i18next';
import { normalizeAdminUser } from '../utils';

const t = ((key: string) => key) as unknown as TFunction;

describe('Admin utils', () => {
    describe('normalizeAdminUser', () => {
        it('should return null for invalid input', () => {
            expect(normalizeAdminUser(t, null)).toBeNull();
            expect(normalizeAdminUser(t, 123)).toBeNull();
            expect(normalizeAdminUser(t, {})).toBeNull(); // No ID
        });

        it('should normalize valid user data', () => {
            const input = {
                id: 'u1',
                email: 'test@test.com',
                name: 'Test User',
                role: 'ADMIN',
                status: 'ACTIVE',
            };
            
            const result = normalizeAdminUser(t, input);
            expect(result).not.toBeNull();
            expect(result?.name).toBe('Test User');
            expect(result?.role).toBe('admin'); // Lowercased
            expect(result?.status).toBe('active');
        });

        it('should handle missing name by using email', () => {
             const input = { id: 'u1', email: 'john.doe@test.com' };
             const result = normalizeAdminUser(t, input);
             expect(result?.name).toBe('john doe');
        });

        it('should normalize nested or alternative fields', () => {
            // Test mapping of _id, mail, roles array etc
            const input = {
                _id: 'u2',
                mail: 'test@test.com',
                roles: ['user'],
                isActive: true
            };
            const result = normalizeAdminUser(t, input);
            expect(result?.id).toBe('u2');
            expect(result?.role).toBe('user');
            expect(result?.status).toBe('active');
        });
    });
});
