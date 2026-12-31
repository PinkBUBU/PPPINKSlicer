# 🍡 PPPINKSlicer

[![Version](https://img.shields.io/badge/version-v1.0.0-ff6b9d?style=flat-square)](https://github.com/PinkBUBU/PPPINKSlicer/releases)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-7dd3c0?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows-b8a4ff?style=flat-square)](https://github.com/PinkBUBU/PPPINKSlicer/releases)

> 一款基于 **PrusaSlicer** 切片引擎、参照 **Bambu Studio** 多盘工作流打造的现代开源 3D 打印切片软件。

## ✨ 核心特性（v1.0.0）

- 🌸 **柔和马卡龙 UI & 夜间模式**：奶油白底色 + 樱花粉 / 薄荷绿配色、深紫护眼夜间模式、小喷头吉祥物动画，100% 纯离线渲染（零外部 CDN 依赖）
- 🖨️ **8 大主流品牌 28 款热门机型库**：内置 **Bambu Lab (含 H2D / X1C / P1S / A1)**、**Prusa (含 CORE One / MK4S / XL)**、**Creality (K2 Plus / K1C / Ender-3 V3)**、**Elegoo (Centauri Carbon / Neptune 4)**、**QIDI (Plus4 / Q1 Pro)**、**Anycubic (Kobra S1 / Kobra 3)**、**FlashForge (AD5M Pro)**、**Voron 2.4 / Sovol SV08**，支持喷嘴直径切换与机型管理弹窗
- 🛠️ **自定义打印机 / 耗材 / 工艺系统**：4 步可视化新建打印机（支持矩形与三角洲**圆形热床**、导入 PrusaSlicer `.ini`、JSON 导入导出）、自定义耗材与工艺预设持久化保存
- ✂️ **3D 智能几何处理**：
  - **按对象覆写参数**：`[全局 | 对象]` 独立覆写单模型壁厚/填充/支撑（自动注入标准 3MF `Slic3r_PE_model.config`）
  - **3D 平面切割**：支持按 Z 高度一分为二或仅保留上下半，自动切面封口
  - **连通壳体拆分（Split to Objects）**：一键将多零件合并 STL 拆分为独立可编辑对象
  - **智能自动摆放（Auto-Orient）**：自动采样最小悬垂与最大贴床面积朝向
- 🧩 **多打印盘工作流**：新建 / 重命名 / 锁定打印盘、多盘并排 3D 预览、自动摆放（溢盘自动开新盘）、单盘 / 全部切片
- ⚙️ **PrusaSlicer CLI 驱动**：自动检测本机 `prusa-slicer-console.exe`，实时解析进度百分比、支持取消与导出 G-code
- 🔍 **增强 G-code 预览**：Web Worker 异步解析、按线型 / 速度 / 层高上色、图例显隐、竖向层滑块、本层步进滑块、空驶路径开关与耗时/用料/费用统计
- 📡 **局域网设备监控 & mDNS 自动发现**：支持 Moonraker (Klipper)、OctoPrint 与 PrusaLink，内置零依赖 **mDNS 局域网一键扫描发现**、实时温度/进度/摄像头画面、速度档位控制与一键上传打印
- 🎯 **耗材校准向导**：内置温度塔、流量校准片与压力提前 (PA) 锐角塔参数化生成，自动注入逐层 G-code 指令并支持写回耗材预设
- 💾 **标准 3MF 项目管理**：支持保存 / 打开多盘标准 `.3mf` 项目文件，首页展示最近项目，项目页汇总分盘用料与 BOM 费用

## 🚀 快速开始

```bash
npm install
npm run dev
```

### 运行测试与构建

```bash
npm test
npm run typecheck
npm run build
```

## 🤝 参与贡献

欢迎提交 PR 或通过 [Submit a Printer Preset](https://github.com/PinkBUBU/PPPINKSlicer/issues/new?template=printer-preset.yml) 贡献新的打印机预设！详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 📄 开源协议

本项目基于 [GNU AGPL-3.0](LICENSE) 开源协议发布。
