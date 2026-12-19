import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, ArrowLeft, ShieldCheck } from 'lucide-react';
import { BrandLogo, Button, Card, Input } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../services/api';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      toast.success(`Welcome back, ${user.name}!`);
      navigate('/dashboard');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail, demoPass) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-background px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Home
          </Link>
        </div>

        <Card padding="p-6 sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <BrandLogo size="lg" showTagline />
            <h1 className="mt-5 text-2xl font-bold text-primary">Staff Sign In</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Sign in with your administrator or caregiver account
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-danger/30 bg-danger-light px-4 py-3 text-sm font-medium text-danger-dark"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink">
                Email Address <span className="text-danger">*</span>
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="caregiver@eldercare.demo"
                  className="min-h-[44px] w-full rounded-xl border border-border bg-surface pl-10 pr-3.5 py-2 text-base text-ink placeholder:text-ink-light focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-ink">
                Password <span className="text-danger">*</span>
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="min-h-[44px] w-full rounded-xl border border-border bg-surface pl-10 pr-11 py-2 text-base text-ink placeholder:text-ink-light focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-ink-muted hover:text-primary"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button type="submit" variant="primary" size="lg" className="w-full" loading={submitting}>
              Sign In to ElderCare
            </Button>
          </form>

          {/* Demo credentials helper for academic evaluation */}
          <div className="mt-6 rounded-xl border border-border bg-background p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary">
              <ShieldCheck className="h-4 w-4 text-secondary" /> Demo Accounts (Fictional)
            </div>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => fillDemo('admin@eldercare.demo', 'Admin@123')}
                className="rounded-lg border border-border bg-surface px-3 py-2 text-left text-xs transition-colors hover:border-secondary hover:bg-secondary-50"
              >
                <span className="block font-bold text-primary">Administrator</span>
                <span className="text-ink-muted">admin@eldercare.demo</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('caregiver@eldercare.demo', 'Care@123')}
                className="rounded-lg border border-border bg-surface px-3 py-2 text-left text-xs transition-colors hover:border-secondary hover:bg-secondary-50"
              >
                <span className="block font-bold text-primary">Caregiver</span>
                <span className="text-ink-muted">caregiver@eldercare.demo</span>
              </button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
