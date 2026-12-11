# Contributing to ULTRON

Thank you for contributing to ULTRON!

## Development Setup
1. Install **Node.js 22+** and **pnpm 11+**.
2. Clone the repository and install dependencies:
   ```bash
   pnpm install
   ```
3. Run checks before opening a pull request:
   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test
   pnpm build
   ```

## Guidelines
- Never commit API keys, `.env` files, `credentials.json`, `.sqlite` databases, or installer binaries.
- Keep desktop automation tools schema-validated and permission-gated.
- Preserve the floating companion's independence from the secondary Settings window.
