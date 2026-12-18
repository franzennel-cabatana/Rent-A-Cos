// Keep the upload free of gradients. The same CSS layer tints the preview and live slideshow.
export async function prepareImage(file, kind = 'banner') {
  if (!file || file.size > 20000000) throw Error('Choose a photo under 20 MB.')
  let bitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw Error('Choose a valid PNG, JPEG or WebP image.')
  }
  const canvas = document.createElement('canvas')
  try {
    const limits = kind === 'costume' ? [1440, 1200, 1024, 800] : [2160, 1700, 1280, 960]
    for (const limit of limits) {
      const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const image = canvas.toDataURL('image/webp', 0.86)
      if (image.startsWith('data:image/webp;') && image.length < 530000) return image
    }
    throw Error('Please choose a smaller photo.')
  } finally {
    bitmap.close()
  }
}
