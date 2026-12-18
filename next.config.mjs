/** @type {import('next').NextConfig} */
const nextConfig = {
  // Remotion Player's autoPlay only starts once on mount; React Strict Mode's
  // dev-only double effect cleanup leaves the player stuck on frame 0.
  reactStrictMode: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "i.pravatar.cc" },
    ],
  },
};

export default nextConfig;
