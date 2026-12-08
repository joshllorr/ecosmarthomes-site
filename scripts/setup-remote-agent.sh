#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "Node version: $(node --version)"
echo "Python3 version: $(python3 --version)"

if [[ -f "package-lock.json" ]]; then
  echo "Installing dependencies from package-lock.json..."
  npm ci
elif node -e "const pkg = require('./package.json'); const hasDeps = Object.keys(pkg.dependencies || {}).length > 0 || Object.keys(pkg.devDependencies || {}).length > 0; process.exit(hasDeps ? 0 : 1);"; then
  echo "Installing dependencies from package.json..."
  npm install
else
  echo "No npm dependencies declared; skipping npm install."
fi

echo "Running baseline site validator..."
node scripts/run-validator.js

echo ""
echo "Setup complete. Useful commands:"
echo "  npm run preview          # Start local preview server on http://127.0.0.1:8080"
echo "  npm run validate:strict  # Run strict SEO & security validation"
