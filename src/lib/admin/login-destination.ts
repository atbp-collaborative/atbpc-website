export function adminLoginDestination(value?: string | null): string {
  // Accept only local admin paths, never an external redirect or another login loop.
  if (!value || !value.startsWith('/admin/') || value.startsWith('/admin/login') || /[\\\r\n]/.test(value)) return '/admin/dashboard';
  return value;
}
