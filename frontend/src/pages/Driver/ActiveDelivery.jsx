import { useState } from 'react'
import { completeDelivery, markPickedUp } from '../../lib/supabaseQueries'
import { OTP_LENGTH, isCompleteOtp, sanitizeOtp } from '../../lib/otp'
import OrderStatusStepper from './OrderStatusStepper'
import { IconMapPin, IconPackage, IconPhone, IconStore, IconUserCircle } from './icons'

export default function ActiveDelivery({ order, onUpdated }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [otp, setOtp] = useState('')

  const handlePickedUp = async () => {
    setBusy(true)
    setError('')
    const { error: updateError } = await markPickedUp(order.id)
    setBusy(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    onUpdated()
  }

  const handleDelivered = async (e) => {
    e.preventDefault()
    if (!isCompleteOtp(otp)) {
      setError(`Enter the ${OTP_LENGTH}-digit code from the customer.`)
      return
    }
    setBusy(true)
    setError('')
    const result = await completeDelivery(order.id, otp)
    setBusy(false)
    if (!result.ok) {
      setOtp('')
      setError(
        result.attempts_left != null
          ? `${result.reason} (${result.attempts_left} ${result.attempts_left === 1 ? 'try' : 'tries'} left)`
          : result.reason,
      )
      return
    }
    onUpdated()
  }

  return (
    <div className="dp-rise-in flex flex-col gap-4 pt-4">
      <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
        <OrderStatusStepper orderId={order.id} />
      </div>

      <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-500">
              <IconStore width={22} height={22} />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wide text-brand-500">Pickup from</span>
              <h3 className="text-base font-bold leading-tight text-slate-900">{order.restaurant?.name}</h3>
              <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-500">
                <IconMapPin width={13} height={13} className="shrink-0 text-slate-400" />
                {order.restaurant?.address_line}
                {order.restaurant?.city ? `, ${order.restaurant.city}` : ''}
              </p>
            </div>
          </div>
        </div>

        {order.status === 'DRIVER_ASSIGNED' && (
          <button
            type="button"
            onClick={handlePickedUp}
            disabled={busy}
            className="mt-4 w-full rounded-md bg-brand-600 hover:bg-brand-700 py-3 text-sm font-bold text-white transition disabled:opacity-50"
          >
            {busy ? 'Working…' : 'Picked up order'}
          </button>
        )}
      </div>

      <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
        <div className="flex items-center gap-2">
          <IconPackage width={16} height={16} className="text-slate-400" />
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Order contents</span>
        </div>
        {order.delivery_instructions && (
          <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <strong>Delivery note:</strong> {order.delivery_instructions}
          </p>
        )}
        {Number(order.tip) > 0 && (
          <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            <strong>Tip:</strong> ₹{Number(order.tip).toFixed(2)} from the customer
          </p>
        )}
        <ul className="mt-2 divide-y divide-slate-100">
          {(order.items ?? []).map((item) => (
            <li key={item.id} className="flex justify-between py-2 text-sm">
              <span className="text-slate-700">
                {item.quantity} × {item.item_name}
                {item.options?.length > 0 && (
                  <span className="block text-xs text-slate-500">{item.options.map((o) => o.name).join(', ')}</span>
                )}
              </span>
              <span className="font-semibold text-slate-900">₹{(item.unit_price * item.quantity).toFixed(2)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-accent-50 text-accent-500">
              <IconUserCircle width={22} height={22} />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wide text-accent-500">Deliver to</span>
              <h3 className="text-base font-bold leading-tight text-slate-900">{order.customer?.full_name}</h3>
              <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-500">
                <IconMapPin width={13} height={13} className="shrink-0 text-slate-400" />
                {order.address?.label && <span className="font-medium text-slate-700">{order.address.label}: </span>}
                {order.address?.address_line}
                {order.address?.city ? `, ${order.address.city}` : ''}
              </p>
            </div>
          </div>
          {order.customer?.phone && (
            <a
              href={`tel:${order.customer.phone}`}
              aria-label="Call customer"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100"
            >
              <IconPhone width={17} height={17} />
            </a>
          )}
        </div>

        {order.status === 'PICKED_UP' && (
          <form onSubmit={handleDelivered} className="mt-4">
            <label htmlFor="delivery-otp" className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Delivery code from customer
            </label>
            <input
              id="delivery-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={OTP_LENGTH}
              placeholder="• • • •"
              value={otp}
              onChange={(e) => setOtp(sanitizeOtp(e.target.value))}
              className="mt-1 w-full rounded-md border border-slate-200 px-4 py-3 text-center text-2xl font-bold tracking-[0.6em] text-slate-900 outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={busy || !isCompleteOtp(otp)}
              className="mt-3 w-full rounded-md bg-emerald-700 hover:bg-emerald-800 py-3 text-sm font-bold text-white transition disabled:opacity-50"
            >
              {busy ? 'Verifying…' : 'Confirm delivery'}
            </button>
          </form>
        )}
      </div>

      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
