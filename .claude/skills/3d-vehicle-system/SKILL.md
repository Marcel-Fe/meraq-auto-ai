---
description: Use for interactive cars, vehicles and machines that must rotate in 3D, expose systems/components and support technical inspection in web or app products.
---

# 3D Vehicle System
1. Identify exact make/model/year/variant only from reliable project data; never fake vehicle-specific geometry.
2. Reuse licensed/owned CAD or 3D assets when available. Otherwise separate illustrative geometry from manufacturer-accurate data.
3. Establish coordinate system, real-world scale, hierarchy and component IDs.
4. Build named assemblies: exterior/body, wheels/brakes, suspension, steering, powertrain, exhaust, cooling, electrical, interior and other project-relevant systems.
5. Support orbit/rotate, zoom, reset view, isolate, hide/show, transparency/x-ray, hotspot labels and component selection when useful.
6. For technical overlays, bind UI information to stable component IDs rather than screen coordinates.
7. Use LODs, lazy loading, texture compression and geometry compression appropriate to the runtime.
8. Provide graceful fallback for devices that cannot render the full scene.
9. Validate dimensions, transform hierarchy, materials, normals, pivot positions and mobile performance.
10. Record provenance and whether the model is illustrative, approximate or verified against technical source data.
