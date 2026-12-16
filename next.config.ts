import { networkInterfaces } from 'node:os';
import withSerwistInit from '@serwist/next';
import type { NextConfig } from 'next';

function getLocalLanOrigins(): string[] {
  if (process.env.NODE_ENV !== 'development') return [];

  const origins = new Set<string>(['localhost', '127.0.0.1']);
  const interfaces = networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) {
        origins.add(entry.address);
      }
    }
  }
  return Array.from(origins);
}

const withSerwist = withSerwistInit({
  swSrc: 'src/sw.ts',
  swDest: 'public/sw.js',
  disable: process.env.NODE_ENV === 'development',
});

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  allowedDevOrigins: getLocalLanOrigins(),
  images: {
    unoptimized: true,
  },
};

export default withSerwist(nextConfig);
