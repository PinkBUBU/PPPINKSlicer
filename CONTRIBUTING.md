# Contributing to PPPINKSlicer 🍡

Thank you for your interest in contributing to **PPPINKSlicer**!

## Development Setup

1. Install **Node.js 22+** (Node 24 recommended) and **PrusaSlicer** (for local CLI slicing).
2. Clone and install dependencies:
   ```bash
   git clone https://github.com/PinkBUBU/PPPINKSlicer.git
   cd PPPINKSlicer
   npm install
   ```
3. Start in development mode:
   ```bash
   npm run dev
   ```

## Running Checks Before Opening a PR

All pull requests must pass unit tests, TypeScript checks, and production bundling:

```bash
npm test
npm run typecheck
npm run build
```

## Contributing a Printer Preset

1. Open **Printer Manager** inside PPPINKSlicer and build or import your printer profile.
2. Export it as `.pppink-printer.json` or add an entry to `electron/presets.ts`.
3. Submit a PR or open a **Submit a Printer Preset** issue!

## License

By contributing, you agree that your contributions will be licensed under **AGPL-3.0-only** (compatible with PrusaSlicer).
