// Clerk publishable key for the FS Marketing production instance
// (frontend API: https://clerk.fsmarketing.pro). Publishable keys are public
// by design; override with VITE_CLERK_PUBLISHABLE_KEY at build time.
export const CLERK_PUBLISHABLE_KEY =
  (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined) ||
  'pk_live_Y2xlcmsuZnNtYXJrZXRpbmcucHJvJA';

export const CLERK_ENABLED = CLERK_PUBLISHABLE_KEY.startsWith('pk_');
