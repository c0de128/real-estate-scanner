/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "ssl.cdn-redfin.com",
      },
      {
        protocol: "https",
        hostname: "**.rdcpix.com",
      },
      {
        protocol: "https",
        hostname: "**.redfin.com",
      },
    ],
  },
};

export default nextConfig;
