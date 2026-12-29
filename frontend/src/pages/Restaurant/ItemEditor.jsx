import { useState } from 'react'
import { supabase } from '../../utils/supabase'
import { uploadPartnerImage } from '../../lib/uploadImage'
import { ItemHelpers } from './MenuAi'

/** Changes a dish that is already on the menu. */
export default function ItemEditor({ item, categories, restaurant, onSaved, onCancel }) {
  const [form, setForm] = useState({
    name: item.name,
    price: String(item.price),
    categoryId: item.category_id ?? '',
    isVeg: item.is_veg,
    description: item.description ?? '',
    imageUrl: item.image_url ?? '',
    imageFile: null,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const save = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !(Number(form.price) > 0)) {
      setError('A dish needs a name and a price above zero.')
      return
    }
    setSaving(true)
    setError('')
    let url = null
    if (form.imageFile) {
      const upload = await uploadPartnerImage(form.imageFile, restaurant.owner_id, `menu/${restaurant.id}`)
      if (upload.error) {
        setSaving(false)
        setError(upload.error.message)
        return
      }
      url = upload.url
    }
    // Asking for the row back shows whether anything was really changed.
    const { data, error: failed } = await supabase
      .from('menu_items')
      .update({
        name: form.name.trim(),
        price: Number(form.price),
        category_id: form.categoryId || null,
        is_veg: form.isVeg,
        description: form.description.trim() || null,
        image_url: url || form.imageUrl || null,
      })
      .eq('id', item.id)
      .select('id')
    setSaving(false)
    if (failed || !data?.length) {
      setError(failed?.message ?? 'The dish was not saved. Please sign in again.')
      return
    }
    onSaved()
  }

  return (
    <form className="rd-item-form" style={{ flexBasis: '100%', width: '100%', gridColumn: '1 / -1' }} onSubmit={save} aria-label={`Edit ${item.name}`}>
      <input aria-label="Item name" placeholder="Item name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
      <input aria-label="Price" type="number" min="0" step="0.01" placeholder="Price" value={form.price} onChange={(e) => set({ price: e.target.value })} />
      <select aria-label="Category" value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
        <option value="">Uncategorized</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      <label className="rd-checkbox">
        <input type="checkbox" checked={form.isVeg} onChange={(e) => set({ isVeg: e.target.checked })} />
        Veg
      </label>
      <label className="rd-file-field">
        New photo
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => set({ imageFile: e.target.files?.[0] ?? null })} />
        <small>{form.imageFile ? form.imageFile.name : 'Leave empty to keep the current photo'}</small>
      </label>
      <ItemHelpers form={form} setForm={setForm} categories={categories} />
      {error && <p className="rd-error" role="alert">{error}</p>}
      <button type="submit" className="rd-btn rd-btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
      <button type="button" className="rd-btn rd-btn-secondary" onClick={onCancel}>Cancel</button>
    </form>
  )
}
