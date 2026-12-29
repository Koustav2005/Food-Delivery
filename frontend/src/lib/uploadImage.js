import { supabase } from '../utils/supabase'

const IMAGE_BUCKET = 'food-images'

export async function uploadPartnerImage(file, userId, folder) {
  if (!file) return { url: null, error: null }
  if (!file.type.startsWith('image/')) return { url: null, error: new Error('Choose an image file.') }
  if (file.size > 5 * 1024 * 1024) return { url: null, error: new Error('Images must be smaller than 5 MB.') }

  const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const path = `${userId}/${folder}/${crypto.randomUUID()}.${extension}`
  const { error: uploadError } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, {
    cacheControl: '31536000',
    contentType: file.type,
    upsert: false,
  })
  if (uploadError) return { url: null, error: uploadError }
  const { data } = supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path)
  return { url: data.publicUrl, error: null }
}
