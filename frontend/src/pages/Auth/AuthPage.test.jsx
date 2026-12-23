import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signInWithOAuth: vi.fn(),
  upsert: vi.fn(),
  deleteEq: vi.fn(),
}))

vi.mock('../../utils/supabase', () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      signInWithPassword: mocks.signInWithPassword,
      signUp: mocks.signUp,
      signInWithOAuth: mocks.signInWithOAuth,
    },
    from: vi.fn(() => ({
      upsert: mocks.upsert,
      delete: vi.fn(() => ({ eq: mocks.deleteEq })),
      select: vi.fn(() => ({
        eq: vi.fn(() => ({ maybeSingle: vi.fn().mockResolvedValue({ data: null }) })),
      })),
    })),
  },
}))

import AuthPage from './AuthPage'

const PENDING_OAUTH_ROLE_KEY = 'tiffin-pending-oauth-role'

describe('AuthPage', () => {
  beforeEach(() => {
    localStorage.clear()
    mocks.getSession.mockReset().mockResolvedValue({ data: { session: null } })
    mocks.signInWithPassword.mockReset().mockResolvedValue({ error: null })
    mocks.signUp.mockReset().mockResolvedValue({ error: null })
    mocks.signInWithOAuth.mockReset().mockResolvedValue({ error: null })
    mocks.upsert.mockReset().mockResolvedValue({ error: null })
    mocks.deleteEq.mockReset().mockResolvedValue({ error: null })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders the login form for the customer role by default', () => {
    render(<AuthPage />)

    expect(screen.getByRole('tab', { name: /customer/i })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /log in as customer/i })).toBeInTheDocument()
  })

  it('switches to the sign up form and shows the extra fields', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /create account/i })).toBeInTheDocument()
  })

  it('shows the restaurant name field only for the restaurant role in sign up mode', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    expect(screen.queryByLabelText(/restaurant name/i)).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /restaurant partner/i }))
    expect(screen.getByLabelText(/restaurant name/i)).toBeInTheDocument()
  })

  it('shows the vehicle type select only for the driver role in sign up mode', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    await user.click(screen.getByRole('tab', { name: /delivery partner/i }))

    expect(screen.getByLabelText(/vehicle type/i)).toBeInTheDocument()
  })

  it('blocks login submission and shows errors when the form is empty', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('button', { name: /log in as customer/i }))

    expect(await screen.findByText(/enter your email/i)).toBeInTheDocument()
    expect(screen.getByText(/enter your password/i)).toBeInTheDocument()
    expect(mocks.signInWithPassword).not.toHaveBeenCalled()
  })

  it('rejects a malformed email address on login', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.type(screen.getByLabelText(/email address/i), 'not-an-email')
    await user.type(screen.getByLabelText(/^password$/i), 'somepassword')
    await user.click(screen.getByRole('button', { name: /log in as customer/i }))

    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument()
    expect(mocks.signInWithPassword).not.toHaveBeenCalled()
  })

  it('validates a phone identifier and logs in with the phone number', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('button', { name: 'Phone' }))

    await user.type(screen.getByLabelText(/mobile number/i), '12345')
    await user.type(screen.getByLabelText(/^password$/i), 'somepassword')
    await user.click(screen.getByRole('button', { name: /log in as customer/i }))
    expect(await screen.findByText(/enter a valid 10-digit mobile number/i)).toBeInTheDocument()

    await user.clear(screen.getByLabelText(/mobile number/i))
    await user.type(screen.getByLabelText(/mobile number/i), '9876543210')
    await user.click(screen.getByRole('button', { name: /log in as customer/i }))

    await waitFor(() =>
      expect(mocks.signInWithPassword).toHaveBeenCalledWith({
        phone: '9876543210',
        password: 'somepassword',
      }),
    )
  })

  it('shows a success message after a valid login', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.type(screen.getByLabelText(/email address/i), 'ananya@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'somepassword')
    await user.click(screen.getByRole('button', { name: /log in as customer/i }))

    expect(await screen.findByText(/welcome back/i)).toBeInTheDocument()
    expect(screen.getByText(/logged in as a customer/i)).toBeInTheDocument()
  })

  it('surfaces the Supabase error message when login fails', async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } })
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.type(screen.getByLabelText(/email address/i), 'ananya@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'wrongpassword')
    await user.click(screen.getByRole('button', { name: /log in as customer/i }))

    expect(await screen.findByText(/invalid login credentials/i)).toBeInTheDocument()
    expect(screen.queryByText(/welcome back/i)).not.toBeInTheDocument()
  })

  it('reports every validation error on an empty sign up submission', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText(/enter your full name/i)).toBeInTheDocument()
    expect(screen.getByText(/enter a valid email address/i)).toBeInTheDocument()
    expect(screen.getByText(/enter a valid 10-digit mobile number/i)).toBeInTheDocument()
    expect(screen.getByText(/use at least 8 characters/i)).toBeInTheDocument()
    expect(screen.getByText(/you must accept the terms/i)).toBeInTheDocument()
    expect(mocks.signUp).not.toHaveBeenCalled()
  })

  it('flags mismatched passwords on sign up', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    await user.type(screen.getByLabelText(/full name/i), 'Ananya Sharma')
    await user.type(screen.getByLabelText(/email address/i), 'ananya@example.com')
    await user.type(screen.getByLabelText(/mobile number/i), '9876543210')
    await user.type(screen.getByLabelText(/^password$/i), 'Passw0rd!')
    await user.type(screen.getByLabelText(/confirm password/i), 'Different1!')
    await user.click(screen.getByLabelText(/i agree to the/i))
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText(/passwords do not match/i)).toBeInTheDocument()
    expect(mocks.signUp).not.toHaveBeenCalled()
  })

  it('requires a restaurant name when signing up as a restaurant partner', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    await user.click(screen.getByRole('tab', { name: /restaurant partner/i }))
    await user.type(screen.getByLabelText(/full name/i), 'Ananya Sharma')
    await user.type(screen.getByLabelText(/email address/i), 'ananya@example.com')
    await user.type(screen.getByLabelText(/mobile number/i), '9876543210')
    await user.type(screen.getByLabelText(/^password$/i), 'Passw0rd!')
    await user.type(screen.getByLabelText(/confirm password/i), 'Passw0rd!')
    await user.click(screen.getByLabelText(/i agree to the/i))
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText(/enter your restaurant name/i)).toBeInTheDocument()
    expect(mocks.signUp).not.toHaveBeenCalled()
  })

  it('submits a complete sign up with the correct role metadata', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    await user.type(screen.getByLabelText(/full name/i), 'Ananya Sharma')
    await user.type(screen.getByLabelText(/email address/i), 'ananya@example.com')
    await user.type(screen.getByLabelText(/mobile number/i), '9876543210')
    await user.type(screen.getByLabelText(/^password$/i), 'Passw0rd!')
    await user.type(screen.getByLabelText(/confirm password/i), 'Passw0rd!')
    await user.click(screen.getByLabelText(/i agree to the/i))
    await user.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() =>
      expect(mocks.signUp).toHaveBeenCalledWith({
        email: 'ananya@example.com',
        password: 'Passw0rd!',
        options: {
          data: {
            full_name: 'Ananya Sharma',
            phone: '9876543210',
            role: 'customer',
          },
        },
      }),
    )
    expect(await screen.findByText(/account created/i)).toBeInTheDocument()
  })

  it('toggles the password field between hidden and visible text', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    const passwordInput = screen.getByLabelText(/^password$/i)
    expect(passwordInput).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: /show password/i }))
    expect(passwordInput).toHaveAttribute('type', 'text')

    await user.click(screen.getByRole('button', { name: /hide password/i }))
    expect(passwordInput).toHaveAttribute('type', 'password')
  })

  it('rates password strength as the user types a stronger password', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    const passwordInput = screen.getByLabelText(/^password$/i)

    await user.type(passwordInput, 'weak')
    expect(screen.getByText('Weak')).toBeInTheDocument()

    await user.clear(passwordInput)
    await user.type(passwordInput, 'Str0ng!Pass')
    expect(screen.getByText('Strong')).toBeInTheDocument()
  })

  it('starts the Google OAuth flow and remembers the selected role', async () => {
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('tab', { name: /delivery partner/i }))
    await user.click(screen.getByRole('button', { name: /google/i }))

    await waitFor(() =>
      expect(mocks.signInWithOAuth).toHaveBeenCalledWith({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      }),
    )
    expect(localStorage.getItem(PENDING_OAUTH_ROLE_KEY)).toBe('driver')
  })

  it('clears the pending OAuth role and shows an error when OAuth fails', async () => {
    mocks.signInWithOAuth.mockResolvedValue({ error: { message: 'OAuth provider unreachable' } })
    const user = userEvent.setup()
    render(<AuthPage />)

    await user.click(screen.getByRole('button', { name: /facebook/i }))

    expect(await screen.findByText(/oauth provider unreachable/i)).toBeInTheDocument()
    expect(localStorage.getItem(PENDING_OAUTH_ROLE_KEY)).toBeNull()
  })
})
