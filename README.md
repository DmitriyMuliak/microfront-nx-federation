# Microfrontend NX Federation

A production-ready microfrontend architecture using NX monorepo, YARN workspaces, Webpack Module Federation, React, and TypeScript.

## Overview

This project implements a scalable, independently deployable microfrontend system with:

- **Shell (Host)** – Main application that orchestrates UI and navigation
- **3 Remotes (MFE Apps)** – Independent feature applications loaded dynamically
- **Module Federation** – Webpack-based module sharing at runtime
- **Independent Deployment** – Each app can be built and deployed separately
- **Multi-Cloud Support** – Deploy to AWS S3+CloudFront or Cloudflare Pages

## Architecture

```
┌────────────────────────────────────────────────────────────────┐
│                    Browser / CDN                               │
│                                                                │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │Shell        │  │MFE App 1     │  │MFE App 2, 3          │   │
│  │(Host)       │  │(Remote)      │  │(Remotes)             │   │
│  │Port 3000    │  │Port 3001     │  │Port 3002, 3003       │   │
│  └─────────────┘  └──────────────┘  └──────────────────────┘   │
│        ▲                ▲                      ▲               │
│        │ fetches remoteEntry.js                │               │
│        └────────────────┴──────────────────────┘               │
└────────────────────────────────────────────────────────────────┘

Each app is independently built and deployed. Shell dynamically
loads remotes at runtime using configurable CDN URLs.
```

## Quick Start

### Installation

Requires Node.js 20+ and YARN 1.22+

```bash
yarn install
```

### Start All Apps (Local Development)

Run shell and all 3 remotes concurrently with hot module reloading:

```bash
yarn start:all
```

Then navigate to:

- **Shell**: http://localhost:3000
- **App 1**: http://localhost:3001
- **App 2**: http://localhost:3002
- **App 3**: http://localhost:3003

### Start Individual Apps

```bash
yarn start:shell
yarn start:app1
yarn start:app2
yarn start:app3
```

### Build All Apps

```bash
yarn build:all
```

Output is in `dist/apps/<app-name>`.

### Build Individual Apps

```bash
yarn build:shell
yarn build:app1
yarn build:app2
yarn build:app3
```

## Project Structure

```
microfront-nx-federation/
├── apps/
│   ├── shell/                    # Host application (port 3000)
│   │   ├── src/
│   │   │   ├── main.tsx
│   │   │   └── app/
│   │   ├── webpack.config.ts    # Module Federation host config
│   │   └── project.json
│   ├── mfe-app1/                 # Remote app 1 (port 3001)
│   │   ├── src/
│   │   ├── webpack.config.ts    # Module Federation remote config
│   │   └── project.json
│   ├── mfe-app2/                 # Remote app 2 (port 3002)
│   ├── mfe-app3/                 # Remote app 3 (port 3003)
│   └── ...
├── libs/
│   ├── shared-types/             # Shared TypeScript types
│   └── shared-ui/                # Optional shared UI components
├── docs/
│   ├── deployment-guide.md       # Full deployment instructions
│   ├── dev-setup.md              # Development environment setup
│   └── ...
├── scripts/
│   ├── deploy-aws-all.sh        # Deploy to AWS S3+CloudFront
│   ├── deploy-cloudflare-all.sh # Deploy to Cloudflare Pages
│   └── ...
├── IMPLEMENTATION_PLAN.md        # Project roadmap (5 stages)
├── package.json                  # Root workspace configuration
├── nx.json                       # NX configuration
├── tsconfig.base.json            # TypeScript base config
└── README.md                     # This file
```

## Development

### Commands

| Command            | Purpose                       |
| ------------------ | ----------------------------- |
| `yarn start:all`   | Start all 4 apps concurrently |
| `yarn start:shell` | Start shell only              |
| `yarn build:all`   | Build all apps for production |
| `yarn build:shell` | Build shell only              |
| `yarn lint`        | Lint all code                 |
| `yarn test`        | Run all tests                 |

### Hot Module Reloading

When you save a file in any app while `yarn start:all` is running:

1. The app rebuilds automatically
2. Browser DevTools shows the update
3. Shell refreshes to load the new remote code
4. **No full page reload needed** (with proper HMR configuration)

### Code Style

- **Language**: TypeScript (strict mode)
- **Framework**: React 18
- **Linter**: ESLint
- **Formatter**: Prettier (configured)

Code must pass linting before commit:

```bash
yarn lint
```

## Deployment

### Overview

This project supports two cloud platforms:

1. **AWS S3 + CloudFront** – Simple, cost-effective, global CDN
2. **Cloudflare Pages** – Git-integrated, automatic deployments

Each app deploys independently. The shell reads remote URLs from environment variables at build time.

### Quick Deployment

**Deploy all apps to AWS:**

```bash
export MFE_APP1_URL=https://d1234.cloudfront.net
export MFE_APP2_URL=https://d5678.cloudfront.net
export MFE_APP3_URL=https://d9012.cloudfront.net

./scripts/deploy-aws-all.sh
```

**Deploy all apps to Cloudflare Pages:**

```bash
./scripts/deploy-cloudflare-all.sh
```

### Full Documentation

See **[docs/deployment-guide.md](docs/deployment-guide.md)** for:

- Architecture overview and how Module Federation works
- Detailed AWS S3 + CloudFront setup
- Cloudflare Pages deployment
- Environment variable configuration
- Cache invalidation strategies
- Monitoring and rollback procedures
- Local development with hot reloading

### Independent Remote Updates

**Key benefit**: Update a single remote without rebuilding the shell.

```bash
# Team A: Update and deploy App 1
yarn build:app1
aws s3 sync dist/apps/mfe-app1 s3://my-company-mfe-app1 --delete

# Shell continues working with the old version
# On next user request, shell fetches the new remoteEntry.js from App 1
# User sees updated App 1 without shell rebuild/redeploy
```

## Environment Variables

| Variable       | Purpose           | Example                                |
| -------------- | ----------------- | -------------------------------------- |
| `MFE_APP1_URL` | CDN URL for App 1 | `https://d1234.cloudfront.net`         |
| `MFE_APP2_URL` | CDN URL for App 2 | `https://d5678.cloudfront.net`         |
| `MFE_APP3_URL` | CDN URL for App 3 | `https://d9012.cloudfront.net`         |
| `APP_ENV`      | Environment       | `production`, `staging`, `development` |

### Local Development

Create `.env.local` in project root:

```bash
MFE_APP1_URL=http://localhost:3001
MFE_APP2_URL=http://localhost:3002
MFE_APP3_URL=http://localhost:3003
APP_ENV=development
```

These are the defaults for `yarn start:all`.

## Module Federation

### How It Works

1. **remoteEntry.js** – Each app exports a manifest of exposed modules
2. **Shared Dependencies** – React, React-DOM, and other common libs are shared
3. **Runtime Loading** – Shell uses Webpack to dynamically import remote modules
4. **Versioning** – Each app can use compatible versions independently

### Exposing Components from a Remote

In `apps/mfe-app1/webpack.config.ts`:

```typescript
const mf = require('@nrwl/react/plugins/module-federation');

module.exports = mf.withModuleFederation({
  name: 'mfe-app1',
  filename: 'remoteEntry.js',
  exposes: {
    './Button': './src/lib/Button.tsx',
    './Card': './src/lib/Card.tsx',
  },
  shared: ['react', 'react-dom'],
});
```

### Loading Components in Shell

```typescript
// apps/shell/src/App.tsx
import { Suspense, lazy } from "react";

const RemoteButton = lazy(() =>
  import("mfe_app1/Button").then(m => ({ default: m.Button }))
);

export default function App() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <RemoteButton />
    </Suspense>
  );
}
```

## Troubleshooting

### Issue: "remoteEntry.js not found"

**Cause**: Remote app is not running or webpack is not configured correctly.

**Solution**:

```bash
# Ensure the remote is running
yarn start:app1

# Verify the file exists
curl http://localhost:3001/remoteEntry.js
```

### Issue: CORS errors when loading remotes

**Cause**: webpack DevServer CORS headers are missing.

**Solution**: Ensure webpack config includes:

```typescript
devServer: {
  headers: {
    "Access-Control-Allow-Origin": "*",
  },
}
```

### Issue: Hot module reloading not working

**Cause**: HMR is disabled or slow.

**Solution**: Rebuild and check webpack DevServer settings:

```typescript
devServer: {
  hot: true,
  port: 3001,
}
```

### Issue: Old code showing in production

**Cause**: Cache TTL is too long.

**Solution**: See [Cache Invalidation Strategy](docs/deployment-guide.md#cache-invalidation-strategy) in deployment guide.

## Testing

Run tests for all apps:

```bash
yarn test
```

Run tests for a specific app:

```bash
yarn test:shell
yarn test:app1
```

## CI/CD

See `.github/workflows/` for GitHub Actions pipelines (if configured).

## Documentation

- **[IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)** – Project roadmap with 5 stages
- **[docs/deployment-guide.md](docs/deployment-guide.md)** – Full deployment instructions
- **[docs/dev-setup.md](docs/dev-setup.md)** – Development environment setup (if exists)

## Stack

| Layer               | Technology                       |
| ------------------- | -------------------------------- |
| **Package Manager** | YARN workspaces                  |
| **Monorepo**        | NX 20+                           |
| **Bundler**         | Webpack 5 with Module Federation |
| **Runtime**         | React 18                         |
| **Language**        | TypeScript 5.4                   |
| **Linter**          | ESLint 9                         |
| **Node**            | 20+                              |

## License

MIT
