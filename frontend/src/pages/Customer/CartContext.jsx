import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { lineIdFor, unitPriceFor } from '../../lib/cartOptions'
import ReplaceCartDialog from './ReplaceCartDialog'

const CartContext = createContext(null)
const STORAGE_KEY = 'tiffin-cart'

function readStoredCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { restaurantId: null, restaurantName: '', items: [] }
    const stored = JSON.parse(raw)
    // Carts saved before customization existed have no lineId/options.
    return {
      ...stored,
      items: (stored.items ?? []).map((i) => ({
        ...i,
        lineId: i.lineId ?? i.menuItemId,
        options: i.options ?? [],
      })),
    }
  } catch {
    return { restaurantId: null, restaurantName: '', items: [] }
  }
}

export function CartProvider({ children }) {
  const [cart, setCart] = useState(readStoredCart)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart))
    } catch {
      // ignore write failures (private browsing, quota, etc.)
    }
  }, [cart])

  // Set while the customer is being asked about replacing their cart.
  const [asking, setAsking] = useState(null)

  // Adds dishes from one restaurant: [{ menuItem, quantity, selection }].
  // Resolves to false if the customer keeps another restaurant's cart.
  const addMany = async (restaurant, lines) => {
    if (cart.restaurantId && cart.restaurantId !== restaurant.id && cart.items.length > 0) {
      const replace = await new Promise((resolve) => setAsking({ to: restaurant.name, resolve }))
      setAsking(null)
      if (!replace) return false
    }
    setCart((prev) => {
      const items = prev.restaurantId === restaurant.id ? [...prev.items] : []
      // `selection` is the picked options (see lib/cartOptions.js). Same item
      // and options merge into one line; different options make a new line.
      for (const { menuItem, quantity, selection } of lines) {
        const lineId = lineIdFor(menuItem.id, selection)
        const at = items.findIndex((i) => i.lineId === lineId)
        if (at >= 0) items[at] = { ...items[at], quantity: items[at].quantity + quantity }
        else {
          items.push({
            lineId,
            menuItemId: menuItem.id,
            name: menuItem.name,
            price: unitPriceFor(menuItem.price, selection),
            options: selection,
            isVeg: menuItem.is_veg,
            quantity,
          })
        }
      }
      return { restaurantId: restaurant.id, restaurantName: restaurant.name, items }
    })
    return true
  }

  const addItem = (restaurant, menuItem, selection = []) => addMany(restaurant, [{ menuItem, quantity: 1, selection }])

  const removeItem = (lineId) => {
    setCart((prev) => ({ ...prev, items: prev.items.filter((i) => i.lineId !== lineId) }))
  }

  const setQuantity = (lineId, quantity) => {
    setCart((prev) => {
      if (quantity <= 0) return { ...prev, items: prev.items.filter((i) => i.lineId !== lineId) }
      return { ...prev, items: prev.items.map((i) => (i.lineId === lineId ? { ...i, quantity } : i)) }
    })
  }

  const clear = () => setCart({ restaurantId: null, restaurantName: '', items: [] })

  const subtotal = useMemo(
    () => cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0),
    [cart.items],
  )
  const itemCount = useMemo(() => cart.items.reduce((sum, i) => sum + i.quantity, 0), [cart.items])

  const value = {
    ...cart,
    addItem,
    addMany,
    removeItem,
    setQuantity,
    clear,
    subtotal,
    itemCount,
  }

  return (
    <CartContext.Provider value={value}>
      {children}
      {asking && (
        <ReplaceCartDialog
          from={cart.restaurantName}
          to={asking.to}
          count={itemCount}
          onKeep={() => asking.resolve(false)}
          onReplace={() => asking.resolve(true)}
        />
      )}
    </CartContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components -- Provider and its hook belong together, same pattern would apply to any React Context.
export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within a CartProvider')
  return ctx
}
