import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthAlert } from '../components/AuthAlert';
import { AuthCardHeader } from '../components/AuthCardHeader';
import { AuthLayout } from '../components/AuthLayout';
import { AuthSubmitButton } from '../components/AuthSubmitButton';
import { AuthSwitch } from '../components/AuthSwitch';
import { TextField } from '../components/TextField';

export function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('customer'); // "customer" or "agent"
  const [error, setError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault(); // stop the page from reloading
    setError('');
    setConfirmError('');

    if (password !== confirmPassword) {
      setConfirmError('Passwords do not match');
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, role }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || 'We could not create your account. Please try again.');
        return;
      }

      // The login page shows a different message for an agent, who must wait for an admin
      navigate('/login', { state: { registered: role } });
    } catch {
      setError('We could not reach the server. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <AuthCardHeader
        title="Create account"
        subtitle="Submit and track your support requests in one place."
      />

      <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
        {error && <AuthAlert>{error}</AuthAlert>}

        <TextField
          id="register-name"
          label="Full name"
          value={name}
          onChange={setName}
          placeholder="Alex Morgan"
          autoComplete="name"
          disabled={submitting}
        />

        <TextField
          id="register-email"
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          placeholder="you@company.com"
          autoComplete="email"
          disabled={submitting}
        />

        <div>
          <label htmlFor="register-role" className="mb-2 block text-[13px] font-medium text-zinc-700">
            I am a
          </label>
          <select
            id="register-role"
            value={role}
            onChange={(event) => setRole(event.target.value)}
            disabled={submitting}
            className="h-11 w-full rounded-lg border border-zinc-300 bg-stone-50 px-3 text-sm text-zinc-900 outline-none hover:border-zinc-400 focus:border-zinc-900 focus:bg-white focus:ring-2 focus:ring-zinc-900/10 disabled:opacity-70"
          >
            <option value="customer">Customer (I need help)</option>
            <option value="agent">Support agent (needs admin approval)</option>
          </select>
          {role === 'agent' && (
            <p className="mt-1.5 text-xs leading-snug text-zinc-500">
              An admin must approve agent accounts before you can sign in.
            </p>
          )}
        </div>

        <TextField
          id="register-password"
          label="Password"
          type="password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setConfirmError('');
          }}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          minLength={8}
          disabled={submitting}
        />

        <TextField
          id="register-confirm-password"
          label="Confirm password"
          type="password"
          value={confirmPassword}
          onChange={(value) => {
            setConfirmPassword(value);
            setConfirmError('');
          }}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          error={confirmError}
          disabled={submitting}
        />

        <AuthSubmitButton busy={submitting} label="Create account" busyLabel="Creating account…" />
      </form>

      <AuthSwitch prompt="Already have an account?" linkText="Sign in" to="/login" />
    </AuthLayout>
  );
}
