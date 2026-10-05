---
description: Use to validate imported or generated 3D assets before they enter a product pipeline.
---

# 3D Asset Validation
Check, as applicable:
- real-world scale and units
- axis/orientation and origin/pivots
- hierarchy and stable object names/IDs
- normals/tangents and manifold issues
- UVs and texture references
- PBR material sanity
- animation clips, skeleton/rig and skin weights
- missing external files
- triangle count and draw calls
- texture dimensions/memory
- GLB/glTF validation for web targets
- LODs and collision meshes where required
- licensing/provenance metadata

Report failures explicitly; do not silently accept a broken asset.
