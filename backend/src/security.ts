import type { RequestHandler } from "express";

// The app has no login of its own; it is meant to sit behind a reverse
// proxy that does authentication (see README). These are the protections
// that still belong in the app itself.

// Content-Security-Policy for the built frontend: only this origin's own
// scripts, styles, fonts and API. Inline style attributes are needed by
// React's style={…} props; the favicon is a data: URI.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.setHeader("Content-Security-Policy", CONTENT_SECURITY_POLICY);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  // Student data must never end up in a search engine, even if the proxy is
  // misconfigured and a crawler gets through.
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  next();
};

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Cross-site request forgery guard. A teacher logged in through the proxy
// carries its session cookie, so a malicious page could otherwise make their
// browser submit a form to this API (e.g. archive or create students).
// Browsers label every request with Sec-Fetch-Site; anything that changes
// data must come from this app's own pages. Requests without the header
// (curl, scripts, very old browsers) aren't a CSRF vector and are let through
// — the proxy's authentication still applies to them.
export const rejectCrossSiteWrites: RequestHandler = (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }
  const site = req.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    res.status(403).json({ error: "Förfrågan nekades" });
    return;
  }
  next();
};
