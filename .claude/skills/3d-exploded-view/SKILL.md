---
description: Use for exploded 3D assemblies, hidden component reveal, underbody views and stepwise part separation for vehicles, machines, products or anatomy-like layered structures.
---

# Exploded / Layered 3D View
- Require a stable scene graph with named parts before animating separation.
- Keep original transforms so every part can return exactly to assembled state.
- Define explosion vectors/offsets per assembly; avoid arbitrary visual scattering.
- Provide states such as assembled, transparent shell, subsystem isolate and exploded.
- Keep labels anchored to component IDs and avoid overlaps when possible.
- Allow filtering by subsystem and progressive reveal.
- For vehicles, support underside camera presets and body transparency when relevant.
- Do not imply mechanical relationships that are not supported by source data.
- Test interaction on touch and mouse/trackpad.
