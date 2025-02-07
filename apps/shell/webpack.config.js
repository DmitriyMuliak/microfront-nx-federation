const { ModuleFederationPlugin } = require('webpack').container;
const HtmlWebpackPlugin = require('html-webpack-plugin');

/**
 * Builds a Webpack "promise-based remote" string.
 *
 * The returned string is embedded verbatim into the output bundle and evaluated
 * at RUNTIME in the browser — not at build time. This means the shell reads
 * window.__MFE_CONFIG__ (set by public/config.js) every time a remote is
 * first loaded, so you can change remote URLs without rebuilding the shell.
 *
 * To update a remote URL in production:
 *   1. Edit public/config.js (or the copy you uploaded to CDN)
 *   2. Upload only config.js to the shell bucket
 *   3. Invalidate CloudFront for /config.js
 *   No shell rebuild or redeploy needed.
 *
 * @param {string} remoteName  - Module Federation container name (e.g. 'mfe_app1')
 * @param {string} configKey   - Key in window.__MFE_CONFIG__ (e.g. 'mfe_app1')
 * @param {number} devPort     - Fallback localhost port for local dev
 */
const dynamicRemote = (
  remoteName,
  configKey,
  devPort,
) => `promise new Promise((resolve, reject) => {
  const config = window.__MFE_CONFIG__ || {};
  const baseUrl = config['${configKey}'] || 'http://localhost:${devPort}';
  const url = baseUrl.replace(/\\/$/, '') + '/remoteEntry.js';

  if (document.querySelector('script[src="' + url + '"]')) {
    // Script already injected — container may already be initialised
    const proxy = {
      get: (request) => window['${remoteName}'].get(request),
      init: (arg) => {
        try { return window['${remoteName}'].init(arg); }
        catch (e) { /* already initialised */ }
      },
    };
    return resolve(proxy);
  }

  const script = document.createElement('script');
  script.src = url;
  script.onload = () => {
    const proxy = {
      get: (request) => window['${remoteName}'].get(request),
      init: (arg) => {
        try { return window['${remoteName}'].init(arg); }
        catch (e) { /* already initialised */ }
      },
    };
    resolve(proxy);
  };
  script.onerror = () => {
    console.error('[MFE] Failed to load remote "${remoteName}" from ' + url);
    // Resolve with a stub so the shell does not crash — ErrorBoundary handles the UI.
    resolve({
      get: () => Promise.resolve(() => null),
      init: () => {},
    });
  };
  document.head.appendChild(script);
})`;

module.exports = {
  entry: './src/index.ts',
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.jsx'],
  },
  module: {
    rules: [
      {
        test: /\.[jt]sx?$/,
        use: 'ts-loader',
        exclude: /node_modules/,
      },
    ],
  },
  plugins: [
    new ModuleFederationPlugin({
      name: 'shell',
      // Promise-based remotes: URLs are resolved at RUNTIME from window.__MFE_CONFIG__
      remotes: {
        mfe_app1: dynamicRemote('mfe_app1', 'mfe_app1', 3001),
        mfe_app2: dynamicRemote('mfe_app2', 'mfe_app2', 3002),
        mfe_app3: dynamicRemote('mfe_app3', 'mfe_app3', 3003),
      },
      shared: {
        react: { singleton: true, requiredVersion: '^19.0.0' },
        'react-dom': { singleton: true, requiredVersion: '^19.0.0' },
      },
    }),
    new HtmlWebpackPlugin({
      template: './public/index.html',
    }),
  ],
  devServer: {
    port: 3000,
    historyApiFallback: true,
    headers: {
      'Access-Control-Allow-Origin': '*',
    },
    // Serve public/ directory so config.js is accessible at /config.js during dev
    static: {
      directory: './public',
    },
  },
};
