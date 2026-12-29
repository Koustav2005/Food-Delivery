import { useEffect, useState } from 'react'
import { getDriverHistory } from '../../lib/supabaseQueries'
import { IconHistory, IconMapPin, IconStarFilled, IconStore } from './icons'

export default function DriverHistory({ driver }) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    getDriverHistory(driver.id).then(({ data }) => {
      if (active) {
        setOrders(data ?? [])
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [driver.id])

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
      </div>
    )
  }

  if (orders.length === 0) {
    return (
      <div className="dp-rise-in mt-4 flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-200 bg-white/60 px-6 py-12 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-brand-500">
          <IconHistory width={24} height={24} />
        </div>
        <p className="text-sm font-semibold text-slate-700">No completed deliveries yet.</p>
        <p className="max-w-[220px] text-xs text-slate-500">Deliveries you complete will show up here.</p>
      </div>
    )
  }

  return (
    <div className="dp-rise-in flex flex-col gap-3 pt-4">
      {orders.map((order) => {
        // One rating per order (unique order_id), so this arrives as an object, not a list.
        const rating = [order.driver_ratings].flat()[0]
        return (
          <div key={order.id} className="rounded-xl bg-white p-4 ring-1 ring-slate-200">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-500">
                  <IconStore width={19} height={19} />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">{order.restaurant?.name}</p>
                  <p className="flex items-center gap-1 text-xs text-slate-500">
                    <IconMapPin width={12} height={12} className="shrink-0 text-slate-400" />
                    {order.restaurant?.address_line}
                    {order.restaurant?.city ? `, ${order.restaurant.city}` : ''}
                  </p>
                </div>
              </div>
              <p className="shrink-0 text-sm font-extrabold text-slate-900">₹{order.total}</p>
            </div>

            <p className="mt-2 pl-[52px] text-xs text-slate-500">
              Delivered to {order.address?.address_line}
              {order.address?.city ? `, ${order.address.city}` : ''}
            </p>

            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2">
              <p className="text-xs text-slate-400">
                {order.delivered_at ? new Date(order.delivered_at).toLocaleString() : ''}
              </p>
              {rating ? (
                <span className="flex items-center gap-0.5 text-amber-400">
                  {Array.from({ length: 5 }, (_, i) => (
                    <IconStarFilled
                      key={i}
                      width={13}
                      height={13}
                      className={i < rating.rating ? 'text-amber-400' : 'text-slate-200'}
                    />
                  ))}
                </span>
              ) : (
                <span className="text-xs text-slate-400">Not rated</span>
              )}
            </div>
            {rating?.comment && <p className="mt-1.5 text-xs italic text-slate-500">"{rating.comment}"</p>}
          </div>
        )
      })}
    </div>
  )
}
