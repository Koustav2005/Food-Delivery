import { useEffect, useState } from 'react'
import { supabase } from '../../utils/supabase'
import { getDriver } from '../../lib/supabaseQueries'
import DriverHome from './DriverHome'
import DriverProfile from './DriverProfile'
import DriverEarnings from './DriverEarnings'
import DriverHistory from './DriverHistory'
import useDriverDispatch from './useDriverDispatch'
import { IconHome, IconWallet, IconHistory, IconUserCircle, IconLogOut } from './icons'
import './driver.css'

const TABS = [
  { key: 'home', label: 'Home', icon: IconHome },
  { key: 'earnings', label: 'Earnings', icon: IconWallet },
  { key: 'history', label: 'History', icon: IconHistory },
  { key: 'profile', label: 'Profile', icon: IconUserCircle },
]

export default function DriverPortal({ user }) {
  const [driver, setDriver] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('home')

  // Lives here, not in DriverHome, so offers keep arriving on every tab.
  const dispatch = useDriverDispatch(driver)

  useEffect(() => {
    let active = true
    getDriver(user.id).then(({ data }) => {
      if (active) {
        setDriver(data ?? null)
        setLoading(false)
      }
    })
    return () => {
      active = false
    }
  }, [user.id])

  if (loading) {
    return (
      <div className="driver-portal flex min-h-screen items-center justify-center bg-brand-50">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
      </div>
    )
  }

  if (!driver) {
    return (
      <div className="driver-portal flex min-h-screen items-center justify-center bg-brand-50 p-6 text-center">
        <p className="text-sm text-slate-500">Couldn't load your driver profile.</p>
      </div>
    )
  }

  const onTrip = tab === 'home' && Boolean(dispatch.activeOrder)

  return (
    <div className="driver-portal min-h-screen bg-[#f9faf6] pb-28">
      {!onTrip && (
      <header className="dp-hero rounded-b-3xl px-5 pb-8 pt-5 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-white/15 text-lg font-bold backdrop-blur">
              {driver.full_name?.trim()?.[0]?.toUpperCase() ?? '?'}
            </div>
            <div>
              <p className="text-xs font-medium text-white/80">{driver.vehicle_type ? `${driver.vehicle_type} partner` : 'Delivery partner'}</p>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold leading-tight">{driver.full_name}</h1>
                <span className="relative flex h-2.5 w-2.5">
                  {driver.is_online && (
                    <span className="dp-online-dot absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                  )}
                  <span
                    className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                      driver.is_online ? 'bg-emerald-400' : 'bg-white/40'
                    }`}
                  />
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            aria-label="Sign out"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25"
          >
            <IconLogOut width={18} height={18} />
          </button>
        </div>
      </header>
      )}

      <main className={`mx-auto max-w-2xl px-4 ${onTrip ? '' : '-mt-4'}`}>
        {tab !== 'home' && dispatch.offer && (
          <button
            type="button"
            onClick={() => setTab('home')}
            className="dp-rise-in mb-3 w-full rounded-md bg-brand-600 px-4 py-3 text-sm font-bold text-white hover:bg-brand-700"
          >
            New delivery offer. Tap to view
          </button>
        )}
        {tab === 'home' && <DriverHome driver={driver} onDriverChange={setDriver} dispatch={dispatch} />}
        {tab === 'earnings' && <DriverEarnings driver={driver} />}
        {tab === 'history' && <DriverHistory driver={driver} />}
        {tab === 'profile' && <DriverProfile driver={driver} />}
      </main>

      <nav className="dp-bottom-nav fixed inset-x-0 bottom-4 mx-auto flex max-w-md items-center justify-between gap-1 rounded-xl border border-slate-100 bg-white/95 p-1.5 backdrop-blur">
        {TABS.map(({ key, label, icon: Icon }) => {
          const active = tab === key
          return (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-md px-2 py-2 text-[10px] font-semibold transition-all ${
                active ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-brand-600'
              }`}
            >
              <Icon width={18} height={18} strokeWidth={active ? 2.1 : 1.8} />
              {label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
