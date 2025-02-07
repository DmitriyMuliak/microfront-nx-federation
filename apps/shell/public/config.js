/**
 * Runtime configuration for the Shell (Host) app.
 *
 * This file is served separately from the main bundle (no-cache header).
 * Replace only this file on CDN to change remote URLs without rebuilding the shell.
 *
 * Production: upload this file to s3://my-company-shell/config.js and invalidate CloudFront.
 * Local dev: this file is served by webpack-dev-server from /public.
 */
window.__MFE_CONFIG__ = {
  mfe_app1: 'http://localhost:3001',
  mfe_app2: 'http://localhost:3002',
  mfe_app3: 'http://localhost:3003',
};
