/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  poweredByHeader: false,
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
        ],
      },
      // Page de pourboire : ouverte aussi dans la Mini App de Telegram (cadre de web.telegram.org sur ordinateur).
      {
        source: "/p",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors https://web.telegram.org https://*.telegram.org; object-src 'none'; base-uri 'self'; form-action 'self'" }],
      },
    ];
  },
};
export default nextConfig;
