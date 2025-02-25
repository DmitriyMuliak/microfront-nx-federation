# Microfrontend Deployment Guide

This guide covers building, deploying, and managing a production microfrontend architecture using Webpack Module Federation, AWS S3+CloudFront, and Cloudflare Pages.

---

## Section 1: Architecture Overview

### System Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                     Browser (User)                               │
│                                                                   │
│  1. Loads shell (index.html + main bundle)                        │
│  2. Loads config.js  →  window.__MFE_CONFIG__ = { urls... }      │
│  3. React.lazy triggers  →  fetches remoteEntry.js per remote     │
│  4. Fetches component chunks from remote CDN                      │
└─────────────────────────────────────────────────────────────────┘
         │ serves                    │ serves
         ▼                           ▼
┌────────────────┐       ┌──────────────────────────────────┐
│  Shell CDN      │       │  Remote CDNs (independent)        │
│  (S3+CF or CF  │       │                                   │
│   Pages)        │       │  mfe-app1  mfe-app2  mfe-app3    │
│                 │       │  /remoteEntry.js (no-cache)       │
│  index.html     │       │  /src_App.abc123.js (immutable)   │
│  config.js      │       └──────────────────────────────────┘
│  main.hash.js   │
└────────────────┘
```

### Runtime Config Pattern

The shell reads remote URLs from `window.__MFE_CONFIG__` at **runtime**, not at build time.

```
Shell bucket
├── index.html        ← no-cache (loads config.js before bundle)
├── config.js         ← no-cache (sets window.__MFE_CONFIG__)
├── main.abc123.js    ← immutable (1 year)
└── vendors.def456.js ← immutable (1 year)
```

`config.js` content:
```javascript
window.__MFE_CONFIG__ = {
  mfe_app1: 'https://d1111.cloudfront.net',
  mfe_app2: 'https://d2222.cloudfront.net',
  mfe_app3: 'https://d3333.cloudfront.net',
};
```

**To change a remote URL or rollback without rebuilding shell:**
1. Edit `config.js`
2. Upload only `config.js` to the shell bucket
3. Invalidate CloudFront for `/config.js`

### Independent Deployment Benefits

- **Remote URL changes without shell rebuild** — update `config.js` only
- **Rollback in ~30 seconds** — point `config.js` to a previous versioned path
- **Each app is a separate deployment unit** — update one remote without touching others
- **No shared deployment risk** — a remote bug does not crash the shell (ErrorBoundary handles it)
- **Team autonomy** — different teams deploy on their own schedule

---

## Section 2: Build Commands

### Individual App Builds

Build each remote (remotes do not need env vars):
```bash
yarn build:app1
yarn build:app2
yarn build:app3
```

Build shell:
```bash
yarn build:shell
# No env vars needed — URLs come from config.js at runtime
```

Build all:
```bash
yarn build:all
```

### Build Output Structure

```
dist/
├── apps/
│   ├── shell/
│   │   ├── index.html           ← no-cache
│   │   ├── config.js            ← no-cache (copy from public/config.js)
│   │   ├── main.abc123.js       ← immutable
│   │   └── vendors.def456.js    ← immutable
│   ├── mfe-app1/
│   │   ├── remoteEntry.js       ← no-cache (federation manifest)
│   │   ├── src_App.ghi789.js    ← immutable (actual component code)
│   │   └── index.html           ← standalone mode only
│   ├── mfe-app2/
│   │   └── [same structure]
│   └── mfe-app3/
│       └── [same structure]
```

### Key Build Artifacts

| File | Purpose | Cache Strategy |
|------|---------|----------------|
| `remoteEntry.js` | Federation manifest — lists exposed modules and chunk paths | `no-cache` |
| `config.js` | Runtime remote URL config for shell | `no-cache` |
| `index.html` | HTML entry point | `no-cache` |
| `main.{hash}.js` | Main bundle (hash changes with code) | `immutable, max-age=31536000` |
| `src_App.{hash}.js` | Component chunk (hash changes with code) | `immutable, max-age=31536000` |

---

## Section 3: Caching Strategy

### The Two-Tier Rule

**Tier 1 — Never cache (or near-zero TTL):**

| File | Cache-Control | Why |
|------|--------------|-----|
| `remoteEntry.js` | `no-cache` | Must always reflect the latest deployed version |
| `config.js` | `no-cache` | Must always reflect the current remote URL mapping |
| `index.html` | `no-cache` | Must always load the correct script references |

**Tier 2 — Cache forever:**

| File | Cache-Control | Why |
|------|--------------|-----|
| `*.{hash}.js` | `public, max-age=31536000, immutable` | Hash changes on every code change — new hash = new URL |
| `*.{hash}.css` | `public, max-age=31536000, immutable` | Same reason |

### CloudFront Behavior Configuration

Create **two separate Cache Behaviors** per distribution (not the default):

#### Behavior 1: No-cache files (highest priority)

| Setting | Value |
|---------|-------|
| Path pattern | `remoteEntry.js` |
| Cache policy | `CachingDisabled` (AWS managed policy) |
| Origin request policy | `CORS-S3Origin` |
| Compress objects | Yes |

Repeat for `config.js` and `index.html` (or use path pattern `/*.html`).

AWS CLI to create a custom no-cache policy:
```bash
aws cloudfront create-cache-policy --cache-policy-config '{
  "Name": "NoCache",
  "DefaultTTL": 0,
  "MaxTTL": 0,
  "MinTTL": 0,
  "ParametersInCacheKeyAndForwardedToOrigin": {
    "EnableAcceptEncodingGzip": true,
    "EnableAcceptEncodingBrotli": true,
    "HeadersConfig": { "HeaderBehavior": "none" },
    "CookiesConfig": { "CookieBehavior": "none" },
    "QueryStringsConfig": { "QueryStringBehavior": "none" }
  }
}'
```

#### Behavior 2: Immutable hashed assets (lower priority, catches `*.js`)

| Setting | Value |
|---------|-------|
| Path pattern | `*.js` |
| Cache policy | `CachingOptimized` (AWS managed policy) |
| Default TTL | `31536000` (1 year) |
| Max TTL | `31536000` |

#### S3 metadata at upload time

Set cache headers per file during `aws s3 sync`:
```bash
# Immutable hashed chunks
aws s3 sync dist/apps/mfe-app1/ s3://my-mfe-app1/ \
  --cache-control "public, max-age=31536000, immutable" \
  --exclude "remoteEntry.js" --exclude "index.html"

# No-cache files
aws s3 cp dist/apps/mfe-app1/remoteEntry.js s3://my-mfe-app1/remoteEntry.js \
  --cache-control "no-cache, no-store, must-revalidate"
aws s3 cp dist/apps/mfe-app1/index.html s3://my-mfe-app1/index.html \
  --cache-control "no-cache, no-store, must-revalidate"
```

---

## Section 4: AWS Deployment

### Prerequisites

- AWS account with S3 and CloudFront access
- AWS CLI installed: `aws --version`
- Credentials configured: `aws configure`

### S3 Bucket Setup

Create one bucket per app:
```bash
aws s3 mb s3://my-company-shell      --region us-east-1
aws s3 mb s3://my-company-mfe-app1   --region us-east-1
aws s3 mb s3://my-company-mfe-app2   --region us-east-1
aws s3 mb s3://my-company-mfe-app3   --region us-east-1
```

Enable public read — add this bucket policy (repeat per bucket, change resource ARN):
```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": "*",
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::my-company-mfe-app1/*"
  }]
}
```

Enable static website hosting on each bucket:
```bash
aws s3 website s3://my-company-mfe-app1 \
  --index-document index.html \
  --error-document index.html
```

### CloudFront Distribution Setup

Create a distribution for each bucket via AWS Console:

1. CloudFront → Create Distribution
2. **Origin Domain**: select the S3 bucket
3. **Viewer Protocol Policy**: Redirect HTTP to HTTPS
4. **Cache Policy**: `CachingOptimized` (default — will be overridden per path pattern below)
5. **Origin Request Policy**: `CORS-S3Origin`
6. After creation, **add Cache Behaviors** as described in Section 3

Record each distribution domain (e.g., `d1111abcd.cloudfront.net`).

### Step-by-Step: Deploy a Remote App

```bash
# Build the remote (no env vars needed)
yarn build:app1

# Upload immutable chunks
aws s3 sync dist/apps/mfe-app1/ s3://my-company-mfe-app1/ \
  --delete \
  --cache-control "public, max-age=31536000, immutable" \
  --exclude "remoteEntry.js" \
  --exclude "index.html"

# Upload no-cache files
aws s3 cp dist/apps/mfe-app1/remoteEntry.js s3://my-company-mfe-app1/remoteEntry.js \
  --cache-control "no-cache, no-store, must-revalidate"
aws s3 cp dist/apps/mfe-app1/index.html s3://my-company-mfe-app1/index.html \
  --cache-control "no-cache, no-store, must-revalidate"

# Invalidate CloudFront (only remoteEntry.js — chunks are immutable)
aws cloudfront create-invalidation \
  --distribution-id E1111APP1 \
  --paths "/remoteEntry.js"

echo "mfe-app1 deployed. Shell will pick up changes on next page load."
```

### Step-by-Step: Deploy Shell

The shell does **not** need remote URLs at build time. Build once, configure via `config.js`:

```bash
# Build shell (no MFE_* env vars needed)
yarn build:shell

# Upload immutable chunks
aws s3 sync dist/apps/shell/ s3://my-company-shell/ \
  --delete \
  --cache-control "public, max-age=31536000, immutable" \
  --exclude "index.html" \
  --exclude "config.js"

# Upload no-cache files
aws s3 cp dist/apps/shell/index.html s3://my-company-shell/index.html \
  --cache-control "no-cache, no-store, must-revalidate"

# Create production config.js with real CDN URLs
cat > /tmp/config.js << 'EOF'
window.__MFE_CONFIG__ = {
  mfe_app1: 'https://d1111.cloudfront.net',
  mfe_app2: 'https://d2222.cloudfront.net',
  mfe_app3: 'https://d3333.cloudfront.net',
};
EOF

aws s3 cp /tmp/config.js s3://my-company-shell/config.js \
  --cache-control "no-cache, no-store, must-revalidate" \
  --content-type "application/javascript"

# Invalidate CloudFront
aws cloudfront create-invalidation \
  --distribution-id E9999SHELL \
  --paths "/index.html" "/config.js"

echo "Shell deployed."
```

### Full Deployment Script (All Apps)

```bash
#!/bin/bash
# scripts/deploy-aws-all.sh
set -e

SHELL_DIST_ID="E9999SHELL"
APP1_DIST_ID="E1111APP1"
APP2_DIST_ID="E2222APP2"
APP3_DIST_ID="E3333APP3"

MFE_APP1_CDN="https://d1111.cloudfront.net"
MFE_APP2_CDN="https://d2222.cloudfront.net"
MFE_APP3_CDN="https://d3333.cloudfront.net"

deploy_remote() {
  local APP=$1 BUCKET=$2 DIST_ID=$3
  echo "Deploying $APP..."
  aws s3 sync dist/apps/$APP/ s3://$BUCKET/ --delete \
    --cache-control "public, max-age=31536000, immutable" \
    --exclude "remoteEntry.js" --exclude "index.html"
  aws s3 cp dist/apps/$APP/remoteEntry.js s3://$BUCKET/remoteEntry.js \
    --cache-control "no-cache, no-store, must-revalidate"
  aws s3 cp dist/apps/$APP/index.html s3://$BUCKET/index.html \
    --cache-control "no-cache, no-store, must-revalidate"
  aws cloudfront create-invalidation --distribution-id $DIST_ID --paths "/remoteEntry.js"
}

echo "Building all apps..."
yarn build:all

deploy_remote mfe-app1 my-company-mfe-app1 $APP1_DIST_ID
deploy_remote mfe-app2 my-company-mfe-app2 $APP2_DIST_ID
deploy_remote mfe-app3 my-company-mfe-app3 $APP3_DIST_ID

echo "Deploying Shell..."
aws s3 sync dist/apps/shell/ s3://my-company-shell/ --delete \
  --cache-control "public, max-age=31536000, immutable" \
  --exclude "index.html" --exclude "config.js"
aws s3 cp dist/apps/shell/index.html s3://my-company-shell/index.html \
  --cache-control "no-cache, no-store, must-revalidate"

cat > /tmp/config.js << EOF
window.__MFE_CONFIG__ = {
  mfe_app1: '$MFE_APP1_CDN',
  mfe_app2: '$MFE_APP2_CDN',
  mfe_app3: '$MFE_APP3_CDN',
};
EOF
aws s3 cp /tmp/config.js s3://my-company-shell/config.js \
  --cache-control "no-cache, no-store, must-revalidate" \
  --content-type "application/javascript"
aws cloudfront create-invalidation --distribution-id $SHELL_DIST_ID --paths "/index.html" "/config.js"

echo "All apps deployed successfully!"
```

---

## Section 5: Cloudflare Pages Deployment

### Prerequisites

- Cloudflare account with Pages enabled
- Wrangler CLI: `npm install -g wrangler`
- Authenticated: `wrangler login`

### Deploy a Remote App

```bash
yarn build:app1

npx wrangler pages deploy dist/apps/mfe-app1 \
  --project-name mfe-app1 \
  --branch main
```

### Deploy Shell

```bash
yarn build:shell

# Create production config.js
cat > dist/apps/shell/config.js << 'EOF'
window.__MFE_CONFIG__ = {
  mfe_app1: 'https://mfe-app1.pages.dev',
  mfe_app2: 'https://mfe-app2.pages.dev',
  mfe_app3: 'https://mfe-app3.pages.dev',
};
EOF

npx wrangler pages deploy dist/apps/shell \
  --project-name shell \
  --branch main
```

### Cloudflare Cache Rules for remoteEntry.js and config.js

In Cloudflare dashboard → your domain → Caching → Cache Rules:

**Rule: No-cache for manifests**
- Expression: `(http.request.uri.path contains "remoteEntry.js") or (http.request.uri.path contains "config.js") or (http.request.uri.path ends_with ".html")`
- Cache status: **Bypass cache**

**Rule: Immutable for hashed assets**
- Expression: `(http.request.uri.path matches ".*\.[a-f0-9]{8,}\.(js|css)$")`
- Cache status: **Cache Everything**, Edge TTL: **1 year**, Browser TTL: **1 year**

### Rollback on Cloudflare Pages

```bash
# List deployments for a remote
npx wrangler pages deployments list --project-name mfe-app1

# Rollback to a previous deployment
npx wrangler pages deployments rollback <DEPLOYMENT_ID> --project-name mfe-app1
```

---

## Section 6: Changing Remote URL Without Rebuilding Shell

This is fully supported via the **Runtime Config** pattern.

### Scenario: Move APP1 to a new CDN

```bash
# 1. Write the updated config.js
cat > /tmp/config.js << 'EOF'
window.__MFE_CONFIG__ = {
  mfe_app1: 'https://NEW-CDN.cloudfront.net',   // ← changed
  mfe_app2: 'https://d2222.cloudfront.net',
  mfe_app3: 'https://d3333.cloudfront.net',
};
EOF

# 2. Upload only config.js (no rebuild, no redeploy of shell bundle)
aws s3 cp /tmp/config.js s3://my-company-shell/config.js \
  --cache-control "no-cache, no-store, must-revalidate" \
  --content-type "application/javascript"

# 3. Invalidate CloudFront (takes ~30 seconds)
aws cloudfront create-invalidation \
  --distribution-id E9999SHELL \
  --paths "/config.js"

echo "Done. Next page load will use the new URL."
```

**No shell rebuild. No shell redeploy. ~30 seconds total.**

---

## Section 7: Rollback Without Rebuilding Shell

### Strategy: Versioned Paths on CDN

Deploy each release to a versioned path and keep old versions:

```
s3://my-company-mfe-app2/
├── latest/                    ← always points to current release
│   ├── remoteEntry.js
│   └── src_App.abc123.js
├── v1.2.0/                    ← previous release (keep forever)
│   ├── remoteEntry.js
│   └── src_App.def456.js
└── v1.3.0/                    ← broken release
    ├── remoteEntry.js
    └── src_App.xyz789.js
```

Deploy script for versioned releases:
```bash
VERSION="v1.3.0"
APP="mfe-app2"
BUCKET="my-company-mfe-app2"

yarn build:app2

# Deploy to versioned path
aws s3 sync dist/apps/$APP/ s3://$BUCKET/$VERSION/ \
  --cache-control "public, max-age=31536000, immutable" \
  --exclude "remoteEntry.js"
aws s3 cp dist/apps/$APP/remoteEntry.js s3://$BUCKET/$VERSION/remoteEntry.js \
  --cache-control "no-cache, no-store, must-revalidate"

# Also update latest/
aws s3 sync s3://$BUCKET/$VERSION/ s3://$BUCKET/latest/
aws cloudfront create-invalidation --distribution-id E2222APP2 --paths "/latest/remoteEntry.js"
```

config.js uses the `latest/` path:
```javascript
window.__MFE_CONFIG__ = {
  mfe_app1: 'https://d1111.cloudfront.net/latest',
  mfe_app2: 'https://d2222.cloudfront.net/latest',
  mfe_app3: 'https://d3333.cloudfront.net/latest',
};
```

### Rollback APP2 to v1.2.0

```bash
# Edit config.js to pin mfe_app2 to old version
cat > /tmp/config.js << 'EOF'
window.__MFE_CONFIG__ = {
  mfe_app1: 'https://d1111.cloudfront.net/latest',
  mfe_app2: 'https://d2222.cloudfront.net/v1.2.0',  // ← rolled back
  mfe_app3: 'https://d3333.cloudfront.net/latest',
};
EOF

aws s3 cp /tmp/config.js s3://my-company-shell/config.js \
  --cache-control "no-cache, no-store, must-revalidate" \
  --content-type "application/javascript"

aws cloudfront create-invalidation \
  --distribution-id E9999SHELL \
  --paths "/config.js"

echo "APP2 rolled back to v1.2.0. No shell rebuild needed."
```

---

## Section 8: Environment Variables Reference

All remote URLs are now **runtime** config, not build-time env vars.

| Where | Variable / File | When Used |
|-------|----------------|-----------|
| `apps/shell/public/config.js` | `window.__MFE_CONFIG__.mfe_app1` | Runtime (browser) |
| `apps/shell/public/config.js` | `window.__MFE_CONFIG__.mfe_app2` | Runtime (browser) |
| `apps/shell/public/config.js` | `window.__MFE_CONFIG__.mfe_app3` | Runtime (browser) |
| Shell `webpack.config.js` | fallback `devPort` (3001/3002/3003) | Local dev only |

**No build-time env vars are required to build the shell.**

### Alternative: Build-time env vars (simpler, less flexible)

If runtime config is overkill for your setup, you can embed URLs directly into the shell bundle at build time. The original webpack config pattern:

```javascript
// apps/shell/webpack.config.js — build-time approach
const getRemoteEntryUrl = (name, port) => {
  const envVar = process.env[`MFE_${name.toUpperCase()}_URL`];
  return envVar ? `${envVar}/remoteEntry.js` : `http://localhost:${port}/remoteEntry.js`;
};

remotes: {
  mfe_app1: `mfe_app1@${getRemoteEntryUrl('app1', 3001)}`,
}
```

```bash
# Set before building shell
export MFE_APP1_URL=https://d1111.cloudfront.net
export MFE_APP2_URL=https://d2222.cloudfront.net
export MFE_APP3_URL=https://d3333.cloudfront.net
yarn build:shell
```

**Trade-offs:**

| | Build-time env vars | Runtime config.js |
|---|---|---|
| Change remote URL | Rebuild + redeploy shell | Upload config.js only (~30s) |
| Rollback remote | Rebuild + redeploy shell | Upload config.js only (~30s) |
| Setup complexity | Minimal | Needs public/config.js + script tag |
| CI/CD integration | Easy (pass env to build step) | Separate config.js generation step |
| Suitable for | Single team, infrequent deploys | Multi-team, independent deploy cadence |

Use build-time if: all apps are deployed together by one team and rollback speed is not a concern.

---

## Section 9: Local Development

### Start All Apps Together

```bash
yarn start:all
```

Runs:
- Shell on `http://localhost:3000`
- MFE App 1 on `http://localhost:3001`
- MFE App 2 on `http://localhost:3002`
- MFE App 3 on `http://localhost:3003`

`apps/shell/public/config.js` defaults to localhost URLs — no additional config needed.

### Start Individual Apps

```bash
yarn start:shell   # shell only (remotes must also be running)
yarn start:app1    # remote 1 only
```

### Troubleshooting

**CORS error loading remoteEntry.js**
- Ensure each remote's `webpack.config.js` has `headers: { 'Access-Control-Allow-Origin': '*' }` in `devServer`.

**remoteEntry.js 404**
```bash
curl http://localhost:3001/remoteEntry.js   # should return JS
```
Verify the remote app is running on the correct port.

**config.js not loading in browser**
- Check `apps/shell/webpack.config.js` has `static: { directory: './public' }` in `devServer`.
- Open `http://localhost:3000/config.js` — should return the window assignment.

**Shell crashes on missing remote**
- The ErrorBoundary in `App.tsx` shows a fallback instead of crashing.
- Check browser console for `[MFE] Failed to load remote` errors.

---

## Checklist for Production Deployment

- [ ] All apps build without errors: `yarn build:all`
- [ ] `remoteEntry.js` present in each remote build output
- [ ] S3 buckets created and public read policies applied
- [ ] CloudFront distributions created with correct cache behaviors
- [ ] `config.js` uploaded with real CDN URLs and `no-cache` header
- [ ] CloudFront invalidation run for `config.js` and `index.html`
- [ ] Old remote versions kept in versioned S3 paths for rollback
- [ ] Rollback procedure tested in staging
- [ ] CI/CD pipeline configured (GitHub Actions or similar)
- [ ] Monitoring set up (CloudFront cache hit ratio, error rates)
