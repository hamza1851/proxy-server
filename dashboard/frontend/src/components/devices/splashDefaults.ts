import { CustomSplashConfig } from '../../types/index.js';

export const DEFAULT_SPLASH: CustomSplashConfig = {
  enabled: true,
  title: 'ACCESS RESTRICTED BY CYBER OPERATOR',
  badge: '⛔',
  message: 'This domain violates proxy policy. Return to authorized terminals.',
  imageUrl: ''
};

export const isSafeImageUrl = (url: string): boolean => {
  if (!url) return true;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};
