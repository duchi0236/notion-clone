/** @type {import('next').NextConfig} */
const nextConfig = {
  // Separate caches when the same source serves an isolated test and the user preview.
  distDir: process.env.CLAWNOTE_DIST_DIR || ".next",
  experimental: {
    cpus: 2,
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
};

export default nextConfig;
