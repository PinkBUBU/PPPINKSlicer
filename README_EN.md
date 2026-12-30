# 🍡 PPPINKSlicer

> A modern, multi-plate 3D printing slicer powered by **PrusaSlicer CLI**, designed with a clean, friendly macaron UI.

[中文文档](README.md)

## ✨ Features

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
