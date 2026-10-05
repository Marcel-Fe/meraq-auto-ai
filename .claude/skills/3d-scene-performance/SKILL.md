---
description: Use when optimizing interactive 3D scenes for web, PWA, phone, tablet or lower-power hardware.
---

# 3D Scene Performance
- Measure before optimizing where tooling allows.
- Budget triangles, draw calls, materials, lights, shadows, texture memory and animation cost.
- Prefer instancing for repeated meshes.
- Use appropriate geometry and texture compression supported by the runtime.
- Lazy-load optional assemblies and high-detail assets.
- Use LODs and distance-based detail reduction.
- Avoid expensive real-time effects that add little product value.
- Add low-power/reduced-motion fallbacks.
- Test startup time, interaction responsiveness and memory on representative mobile and desktop targets.
