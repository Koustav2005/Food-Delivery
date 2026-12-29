import { useState } from 'react'
import { supabase } from '../../utils/supabase'
import { ai, photoForAi } from '../../lib/aiApi'
import FoodArt from '../../shared/FoodArt'
import '../../shared/ai.css'

function useTask() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (work) => {
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }
  return { busy, error, run }
}

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The first photo the server finds for a dish name. */
async function searchPhoto(name) {
  const photo = await ai(`/restaurant/dish-image?name=${encodeURIComponent(name)}`)
  if (!photo.image) throw new Error('No photo found. Try a simpler name.')
  return photo
}

/** Inside the add-item form: fill it from the chosen photo, or write a description. */
export function ItemHelpers({ form, setForm, categories }) {
  const { busy, error, run } = useTask()

  const fromPhoto = () =>
    run(async () => {
      const found = await ai('/restaurant/dish-photo', await photoForAi(form.imageFile))
      if (!found.name) throw new Error("That doesn't look like a dish. Try another photo.")
      setForm((f) => ({
        ...f,
        name: found.name,
        price: f.price || found.price || '',
        isVeg: found.isVeg,
        description: found.description,
        categoryId: f.categoryId || categories.find((c) => sameName(c.name, found.category))?.id || '',
      }))
    })

  const describe = () =>
    run(async () => {
      const { description } = await ai('/restaurant/describe', { name: form.name, isVeg: form.isVeg })
      setForm((f) => ({ ...f, description }))
    })

  const findImage = () =>
    run(async () => {
      const { image } = await searchPhoto(form.name)
      setForm((f) => ({ ...f, imageUrl: image }))
    })

  return (
    <div style={{ gridColumn: '1 / -1' }}>
      <textarea
        rows={2}
        placeholder="Description (optional)"
        aria-label="Description"
        value={form.description}
        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
      />
      <div className="ai-tools" style={{ marginTop: 8 }}>
        <button type="button" className="ai-btn" onClick={describe} disabled={busy || !form.name.trim()}>
          Write description with AI
        </button>
        <button type="button" className="ai-btn" onClick={fromPhoto} disabled={busy || !form.imageFile}>
          Fill from photo with AI
        </button>
        <button type="button" className="ai-btn" onClick={findImage} disabled={busy || !form.name.trim() || Boolean(form.imageFile)}>
          Find photo on the web
        </button>
        {busy && <small>Working…</small>}
      </div>
      {error && <p className="ai-error" role="alert">{error}</p>}
      {form.imageUrl && !form.imageFile && (
        <div className="ai-tools" style={{ marginTop: 8 }}>
          <img src={form.imageUrl} alt="" style={{ width: 96, height: 72, objectFit: 'cover', borderRadius: 10 }} />
          <button type="button" className="ai-btn" onClick={() => setForm((f) => ({ ...f, imageUrl: '' }))}>Remove photo</button>
        </div>
      )}
    </div>
  )
}

/** One dish read from the menu, with everything on it editable before adding. */
function DishCard({ dish, change }) {
  const { busy, error, run } = useTask()
  return (
    <li className={`ai-card ${dish.keep ? '' : 'off'}`}>
      <div className="ai-card-photo">
        <FoodArt name={dish.name} src={dish.image} />
      </div>
      {dish.isVeg === null && (
        <div className="ai-ask-veg" role="group" aria-label={`Is ${dish.name} veg or non-veg?`}>
          <span>{dish.question}</span>
          <button type="button" className="ai-btn" onClick={() => change({ isVeg: true })}>Veg</button>
          <button type="button" className="ai-btn" onClick={() => change({ isVeg: false })}>Non-veg</button>
        </div>
      )}
      {dish.issues?.map((issue) => <small key={issue} className="ai-issue">{issue}</small>)}
      <input className="ai-card-name" aria-label="Dish name" value={dish.name} onChange={(e) => change({ name: e.target.value })} />
      <label className="ai-card-price">
        ₹
        <input type="number" min="0" aria-label={`Price of ${dish.name}`} placeholder="Price" value={dish.price || ''} onChange={(e) => change({ price: Number(e.target.value) })} />
      </label>
      <textarea rows={3} aria-label={`Description of ${dish.name}`} placeholder="Description (optional)" value={dish.description} onChange={(e) => change({ description: e.target.value })} />
      <div className="ai-card-actions">
        <label>
          <input type="checkbox" checked={dish.keep} onChange={(e) => change({ keep: e.target.checked })} /> Add
        </label>
        {dish.isVeg !== null && (
          <button type="button" onClick={() => change({ isVeg: !dish.isVeg })}>
            Make {dish.isVeg ? 'non-veg' : 'veg'}
          </button>
        )}
      </div>
      {dish.image ? (
        <div className="ai-card-actions">
          <a href={dish.source} target="_blank" rel="noreferrer">Photo source</a>
          <button type="button" onClick={() => change({ image: null })}>Remove photo</button>
        </div>
      ) : (
        <div className="ai-card-actions">
          <small>No photo</small>
          <button type="button" disabled={busy || !dish.name.trim()} onClick={() => run(async () => change(await searchPhoto(dish.name)))}>
            {busy ? 'Searching…' : 'Find photo'}
          </button>
        </div>
      )}
      {error && <small role="alert">{error}</small>}
    </li>
  )
}

/** Photograph a printed menu, review the dishes as cards, then add them at once. */
export function MenuScan({ restaurant, categories, items, onAdded }) {
  const [found, setFound] = useState([])
  const { busy, error, run } = useTask()

  const scan = (file) =>
    run(async () => {
      const result = await ai('/restaurant/menu-scan', await photoForAi(file))
      // One card per dish, from the three lists.
      setFound(
        result.dishes.map((dish, i) => ({
          ...dish,
          image: result.urls[i]?.image ?? null,
          source: result.urls[i]?.source ?? null,
          description: result.descriptions[i] ?? '',
          keep: !items.some((item) => sameName(item.name, dish.name)),
        })),
      )
    })

  const change = (index, patch) => setFound((list) => list.map((x, i) => (i === index ? { ...x, ...patch } : x)))
  const chosen = found.filter((x) => x.keep && x.price > 0 && x.name.trim() && x.isVeg !== null)
  const unanswered = found.filter((x) => x.keep && x.isVeg === null).length
  const unpriced = found.filter((x) => x.keep && !(x.price > 0)).length

  const addAll = () =>
    run(async () => {
      const ids = categories.map((c) => ({ id: c.id, name: c.name }))
      for (const name of new Set(chosen.map((x) => x.category.trim()).filter(Boolean))) {
        if (ids.some((c) => sameName(c.name, name))) continue
        const { data, error: failed } = await supabase.from('menu_categories').insert({ restaurant_id: restaurant.id, name }).select().single()
        if (failed) throw new Error(failed.message)
        ids.push(data)
      }
      const { error: failed } = await supabase.from('menu_items').insert(
        chosen.map((x) => ({
          restaurant_id: restaurant.id,
          category_id: ids.find((c) => sameName(c.name, x.category))?.id ?? null,
          name: x.name.trim(),
          price: x.price,
          is_veg: x.isVeg,
          image_url: x.image,
          description: x.description.trim() || null,
        })),
      )
      if (failed) throw new Error(failed.message)
      setFound([])
      onAdded()
    })

  return (
    <div className="rd-card">
      <h2>Import a printed menu</h2>
      <p>Photograph your menu. You get a card for each dish, with a sample photo, to check before adding.</p>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Menu photo"
        disabled={busy}
        onChange={(e) => {
          if (e.target.files[0]) scan(e.target.files[0])
          e.target.value = ''
        }}
      />
      {busy && <p>Working… reading a menu can take up to a minute.</p>}
      {error && <p className="ai-error" role="alert">{error}</p>}
      {found.length > 0 && (
        <>
          {[null, true, false].map((veg) => {
            const group = found.map((dish, index) => ({ dish, index })).filter((x) => x.dish.isVeg === veg)
            if (!group.length) return null
            return (
              <section key={String(veg)}>
                <h3 className={`ai-diet ${veg === null ? '' : veg ? 'veg' : 'nonveg'}`}>
                  {veg === null ? 'Needs your answer' : veg ? 'Veg' : 'Non-veg'} ({group.length})
                </h3>
                <ul className="ai-cards">
                  {group.map(({ dish, index }) => (
                    <DishCard key={index} dish={dish} change={(patch) => change(index, patch)} />
                  ))}
                </ul>
              </section>
            )
          })}
          <p>Photos and descriptions come from the web, not from your kitchen. Check each one and its licence.</p>
          {unanswered > 0 && <p className="ai-error">Answer veg or non-veg for {unanswered} to add {unanswered === 1 ? 'it' : 'them'}.</p>}
          {unpriced > 0 && <p className="ai-error">{unpriced} without a price will not be added.</p>}
          <button type="button" className="rd-btn rd-btn-primary" onClick={addAll} disabled={busy || !chosen.length}>
            Add {chosen.length} {chosen.length === 1 ? 'dish' : 'dishes'}
          </button>
        </>
      )}
    </div>
  )
}
