import { useEffect, useState } from 'react'
import { getDriverBankAccount, getDriverDocuments, upsertDriverBankAccount } from '../../lib/supabaseQueries'
import { IconBike, IconCheck, IconCreditCard, IconPhone, IconShieldCheck } from './icons'

const DOC_TYPES = [
  { key: 'license', label: 'Driving license' },
  { key: 'rc', label: 'Vehicle RC' },
  { key: 'insurance', label: 'Insurance' },
  { key: 'id_proof', label: 'ID proof' },
]

const STATUS_STYLES = {
  PENDING: 'bg-amber-100 text-amber-700',
  VERIFIED: 'bg-emerald-100 text-emerald-700',
  REJECTED: 'bg-red-100 text-red-700',
}

const EMPTY_BANK_FORM = {
  account_holder_name: '',
  account_number: '',
  ifsc_code: '',
  upi_id: '',
}

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-brand-400 focus:bg-white focus:ring-4 focus:ring-brand-100'

export default function DriverProfile({ driver }) {
  const [documents, setDocuments] = useState([])
  const [loadingDocs, setLoadingDocs] = useState(true)

  const [bankForm, setBankForm] = useState(EMPTY_BANK_FORM)
  const [loadingBank, setLoadingBank] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    getDriverDocuments(driver.id).then(({ data }) => {
      if (active) {
        setDocuments(data ?? [])
        setLoadingDocs(false)
      }
    })

    getDriverBankAccount(driver.id).then(({ data }) => {
      if (!active) return
      if (data) setBankForm(data)
      setLoadingBank(false)
    })

    return () => {
      active = false
    }
  }, [driver.id])

  const docStatus = (docType) => documents.find((d) => d.doc_type === docType)?.status

  const setField = (field, value) => {
    setBankForm((prev) => ({ ...prev, [field]: value }))
    setSaved(false)
  }

  const handleSaveBank = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSaved(false)

    const { data, error: saveError } = await upsertDriverBankAccount(driver.id, {
      account_holder_name: bankForm.account_holder_name,
      account_number: bankForm.account_number,
      ifsc_code: bankForm.ifsc_code || null,
      upi_id: bankForm.upi_id || null,
    })

    setSaving(false)
    if (saveError) {
      setError(saveError.message)
      return
    }
    setBankForm(data)
    setSaved(true)
  }

  return (
    <div className="dp-rise-in flex flex-col gap-4 pt-4">
      <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-md bg-brand-600 text-xl font-extrabold text-white">
            {driver.full_name?.trim()?.[0]?.toUpperCase() ?? '?'}
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">{driver.full_name}</h2>
            <p className="flex items-center gap-1 text-sm text-slate-500">
              <IconPhone width={13} height={13} className="text-slate-400" />
              {driver.phone || driver.email}
            </p>
            {driver.vehicle_type && (
              <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-600">
                <IconBike width={13} height={13} />
                {driver.vehicle_type}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
        <div className="flex items-center gap-2">
          <IconShieldCheck width={16} height={16} className="text-slate-400" />
          <h3 className="text-sm font-bold text-slate-900">KYC documents</h3>
        </div>
        {loadingDocs ? (
          <div className="flex justify-center py-6">
            <div className="h-6 w-6 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
          </div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {DOC_TYPES.map(({ key, label }) => {
              const status = docStatus(key)
              return (
                <li key={key} className="flex items-center justify-between rounded-md bg-slate-50 px-3.5 py-2.5">
                  <span className="text-sm font-medium text-slate-700">{label}</span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                      status ? STATUS_STYLES[status] : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {status ?? 'NOT SUBMITTED'}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
        <div className="flex items-center gap-2">
          <IconCreditCard width={16} height={16} className="text-slate-400" />
          <h3 className="text-sm font-bold text-slate-900">Payout details</h3>
        </div>
        {loadingBank ? (
          <div className="flex justify-center py-6">
            <div className="h-6 w-6 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
          </div>
        ) : (
          <form onSubmit={handleSaveBank} className="mt-3 flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-slate-600">Account holder name</span>
              <input
                type="text"
                required
                value={bankForm.account_holder_name}
                onChange={(e) => setField('account_holder_name', e.target.value)}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-semibold text-slate-600">Account number</span>
              <input
                type="text"
                required
                value={bankForm.account_number}
                onChange={(e) => setField('account_number', e.target.value)}
                className={inputClass}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-semibold text-slate-600">IFSC code</span>
                <input
                  type="text"
                  value={bankForm.ifsc_code ?? ''}
                  onChange={(e) => setField('ifsc_code', e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-semibold text-slate-600">UPI ID</span>
                <input
                  type="text"
                  value={bankForm.upi_id ?? ''}
                  onChange={(e) => setField('upi_id', e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>

            {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
            {saved && (
              <p className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-600">
                <IconCheck width={14} height={14} /> Saved
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="mt-1 rounded-md bg-brand-600 hover:bg-brand-700 py-3 text-sm font-bold text-white transition disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save payout details'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
