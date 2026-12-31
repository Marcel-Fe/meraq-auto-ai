/** Kann das Gerät WebGL? Ohne das bleibt es bei der schematischen Zeichnung. */
export function hasWebgl() {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}
