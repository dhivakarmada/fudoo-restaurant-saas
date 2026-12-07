/** Security headers for every response. A Content-Security-Policy is added in production (it would block Next's dev tooling in development). */
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const prod = process.env.NODE_ENV === "production";
const csp = ["default-src 'self'", "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://sdk.cashfree.com".trim(), "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com data:", "img-src 'self' data: blob: https:", `connect-src 'self' ${api} https://*.razorpay.com https://*.cashfree.com`, "frame-src https://*.razorpay.com https://*.cashfree.com".trim(), "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"].join("; ");
const headers = [
  { key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }, ...(prod ? [{ key: "Content-Security-Policy", value: csp }, { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];
/** @type {import('next').NextConfig} */
export default { reactStrictMode: true, poweredByHeader: false, productionBrowserSourceMaps: false, transpilePackages: ["@repo/ui", "@repo/types", "@repo/design-tokens", "@repo/live"], async headers() { return [{ source: "/:path*", headers }]; } };
