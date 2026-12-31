# 🍡 PPPINKSlicer

> 一款基于 **PrusaSlicer** 切片引擎、参照 **Bambu Studio** 工作流打造的 3D 打印切片软件。

## ✨ 核心特性（v0.9）

- 🌸 **柔和马卡龙 UI & 夜间模式**：奶油白底色 + 樱花粉 / 薄荷绿配色、深紫护眼夜间模式、小喷头吉祥物动画，100% 纯离线渲染
- 🖨️ **8 大主流品牌 26+ 热门机型库**：内置 **Bambu Lab (含 H2D)**、**Prusa (含 CORE One / MK4S / XL)**、**Creality (K2 Plus / K1C / Ender-3 V3)**、**Elegoo (Centauri Carbon / Neptune 4)**、**QIDI (Plus4 / Q1 Pro)**、**Anycubic (Kobra S1 / Kobra 3)**、**FlashForge (AD5M Pro)**、**Voron 2.4 / Sovol SV08**，支持喷嘴直径切换与机型管理弹窗
- 🛠️ **自定义打印机 / 耗材 / 工艺系统**：4 步可视化新建打印机（支持矩形与三角洲**圆形热床**、导入 PrusaSlicer `.ini`）、自定义耗材与工艺预设持久化保存
- 🧩 **按对象覆盖参数 + 3D 平面切割**：支持 `[全局 | 对象]` 独立覆盖单模型墙层数/填充/支撑（自动写入标准 3MF `Slic3r_PE_model.config`），以及 3D 水平平面切割（一分为二 / 保留上下半）
- 🧩 **多打印盘工作流**：支持新建 / 锁定打印盘、多盘并排 3D 预览、自动摆放（溢盘自动开新盘）、单盘 / 全部切片
- 🎨 **交互式 3D 视图**：粉色网格热床、支持导入 STL / OBJ / 3MF、拖拽导入、移动/旋转/缩放手柄、一键放平与 90° 旋转
- ⚙️ **PrusaSlicer CLI 驱动**：自动检测本机 `prusa-slicer-console.exe`，实时解析进度百分比、支持取消与导出 G-code
- 🔍 **增强 G-code 预览**：支持按线型 / 速度 / 层高上色、图例显隐、竖向层滑块、本层步进滑块、空驶路径开关与耗时/用料/费用统计
- 📡 **设备局域网监控**：支持 Moonraker (Klipper)、OctoPrint 与 PrusaLink，实时温度/进度/摄像头画面、速度档位控制与一键上传打印
- 🎯 **耗材校准向导**：内置温度塔、流量校准片与压力提前 (PA) 锐角塔参数化生成，支持一键写回耗材预设
- 💾 **项目管理**：支持保存 / 打开多盘项目文件，首页展示最近项目，项目页汇总分盘用料与费用

## 🚀 快速开始

```bash
npm install
npm run dev
```

## 📄 开源协议

本项目基于 [GNU AGPL-3.0](LICENSE) 开源协议发布。
