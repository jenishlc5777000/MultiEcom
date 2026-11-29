import type { NextConfig } from "next";

/**
 * Image hosts the storefront may show (Admin → Integrations → Image storage).
 * A custom CDN / domain for a bucket goes in IMAGE_HOSTS (comma-separated), then redeploy.
 */
const IMAGE_HOSTS = [
  "res.cloudinary.com",
  "**.amazonaws.com", // Amazon S3 and CloudFront (*.cloudfront.net below)
  "**.cloudfront.net",
  "**.r2.dev", // Cloudflare R2 public bucket URLs
  "**.r2.cloudflarestorage.com",
  "**.digitaloceanspaces.com",
  "**.wasabisys.com",
  "**.backblazeb2.com",
  "**.public.blob.vercel-storage.com", // Vercel Blob
  ...(process.env.IMAGE_HOSTS ?? "").split(",").map((h) => h.trim()).filter(Boolean),
];

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
  images: {
    // Vercel's image resizing has a monthly quota on the free plan; when it runs out every new
    // image fails (402). Uploads are already resized/compressed in the browser (≈500 KB, 1800 px),
    // so they are served as they are.
    unoptimized: true,
    remotePatterns: IMAGE_HOSTS.map((hostname) => ({ protocol: "https" as const, hostname })),
    // Allows the local demo SVGs in /public/demo; served sandboxed with scripts disabled.
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  // Mongoose must stay on the Node.js runtime and not be bundled.
  serverExternalPackages: ["mongoose"],
  // Browsers and search engines ask for /favicon.ico directly: serve the Studio favicon there.
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/pwa-icon/32" }];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
