import { afterEach, expect, test, vi } from 'vitest';
import { getTracks, getPrivacyPolicy, resetAdminStorageToDefaults } from '@/services/mock/adminMockStorage';

afterEach(() => vi.unstubAllGlobals());
test('admin selectors initialize JSON fixtures containing React icons without browser persistence', () => {
  vi.stubGlobal('window', {});
  expect(() => resetAdminStorageToDefaults()).not.toThrow();
  expect(getTracks().length).toBeGreaterThan(0);
  expect(getPrivacyPolicy()).toHaveProperty('title');
});
