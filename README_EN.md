# 🍡 PPPINKSlicer

> A modern, multi-plate 3D printing slicer powered by **PrusaSlicer CLI**, designed with a clean, friendly macaron UI.

[中文文档](README.md)

## ✨ Features (v0.8)

- **26+ Mainstream Printers Across 8 Brands**: Built-in presets for **Bambu Lab (incl. H2D)**, **Prusa (CORE One, MK4S, XL)**, **Creality (K2 Plus, K1C, Ender-3 V3)**, **Elegoo (Centauri Carbon, Neptune 4)**, **QIDI (Plus4, Q1 Pro)**, **Anycubic (Kobra S1, Kobra 3)**, **FlashForge (AD5M Pro)**, and **Voron 2.4 / Sovol SV08** with a searchable Brand Printer Manager & nozzle switcher.
- **Custom Printer Builder**: 4-step wizard supporting rectangular & **circular Delta build plates**, firmware flavors (Klipper / Marlin 2 / RepRapFirmware), acceleration limits, custom G-code templates, preset cloning, **PrusaSlicer `.ini` import**, and JSON export/share.

- **Multi-Plate Workflow**: Create, lock, rename, and slice multiple build plates side-by-side in 3D with automatic 2D bin-packing arrange.
- **Interactive 3D Viewport**: Import STL / OBJ / 3MF (click or drag-and-drop), move/rotate/scale gizmos, lay flat, 90° quick rotate, and 3D point-to-point distance measurement.
- **PrusaSlicer CLI Engine**: Auto-detects local `prusa-slicer-console`, streams real-time slicing progress, supports cancel and G-code export.
- **Rich G-code Preview**: Color by feature type, print speed, or layer height; vertical layer slider, horizontal in-layer move scrubber, travel path toggle, and time/filament/cost statistics.
- **LAN Printer Monitor**: Connect to **Moonraker (Klipper)**, **OctoPrint**, and **PrusaLink** for live temperatures, webcam feed, job controls, speed modes, and one-click upload & print.
- **Calibration Wizard**: Parametric STL generators for Temperature Tower, Flow Rate patches, and Pressure Advance corner tower with one-click write-back to filament presets.
- **Light & Dark Mode + Bilingual UI**: Switch between Sakura Light / Plum Dark themes and English / Chinese UI.

## 🚀 Quick Start

```bash
npm install
npm run dev
```

## 📄 License

Licensed under [GNU AGPL-3.0](LICENSE).
