import { Button, Input } from '@mart/ui';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { getApiErrorMessage } from '../../lib/api';
import { loginUser } from '../../lib/auth.api';
import { useAuthStore } from '../../store/auth.store';

interface FormState {
  email: string;
  subdomain: string;
  password: string;
}

interface FormErrors {
  email?: string;
  subdomain?: string;
  password?: string;
}

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};

  if (!form.email.trim()) {
    errors.email = 'Email is required';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
    errors.email = 'Enter a valid email address';
  }

  if (!form.subdomain.trim()) {
    errors.subdomain = 'Store subdomain is required';
  } else if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(form.subdomain)) {
    errors.subdomain = 'Only lowercase letters, numbers, and hyphens';
  }

  if (!form.password) {
    errors.password = 'Password is required';
  }

  return errors;
}

export function LoginPage(): JSX.Element {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);

  const [form, setForm] = useState<FormState>({
    email: '',
    subdomain: '',
    password: '',
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [apiError, setApiError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: name === 'subdomain' || name === 'email' ? value.toLowerCase() : value,
    }));
    if (errors[name as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
    if (apiError) setApiError('');
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const validationErrors = validate(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsLoading(true);
    setApiError('');

    try {
      const result = await loginUser({
        email: form.email,
        password: form.password,
        subdomain: form.subdomain,
      });
      login(result.tokens, result.user);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setApiError(getApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* ── Left branding panel ─────────────────────────────────────────── */}
      <div className="hidden lg:flex lg:w-5/12 xl:w-1/2 flex-col justify-between bg-gradient-to-br from-gray-900 via-gray-800 to-primary-900 p-12 text-white">
        <div>
          <div className="flex items-center gap-2 mb-16">
            <div className="w-8 h-8 rounded-lg bg-primary-500 flex items-center justify-center">
              <span className="font-bold text-white text-sm">M</span>
            </div>
            <span className="font-semibold text-lg">Mart Platform</span>
          </div>

          <h1 className="text-3xl xl:text-4xl font-bold leading-tight mb-4">
            Your store,
            <br />
            your brand.
          </h1>
          <p className="text-gray-400 text-base leading-relaxed max-w-sm">
            Manage your multi-tenant e-commerce store from one powerful dashboard.
          </p>
        </div>

        <ul className="space-y-3">
          {[
            'Real-time order management',
            'Built-in SEO & analytics tools',
            'Custom domain & storefront theming',
            'Unlimited product variants',
          ].map((feature) => (
            <li key={feature} className="flex items-center gap-3 text-sm text-gray-300">
              <span className="flex-shrink-0 w-5 h-5 rounded-full bg-primary-500/20 flex items-center justify-center">
                <svg
                  className="w-3 h-3 text-primary-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={3}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </span>
              {feature}
            </li>
          ))}
        </ul>
      </div>

      {/* ── Right form panel ─────────────────────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 bg-white">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="flex items-center gap-2 mb-8 lg:hidden">
            <div className="w-7 h-7 rounded-lg bg-primary-600 flex items-center justify-center">
              <span className="font-bold text-white text-xs">M</span>
            </div>
            <span className="font-semibold text-gray-900">Mart Platform</span>
          </div>

          <div className="mb-8">
            <h2 className="text-2xl font-bold text-gray-900">Welcome back</h2>
            <p className="mt-1 text-sm text-gray-500">Sign in to your store dashboard</p>
          </div>

          {apiError && (
            <div className="mb-6 rounded-md bg-red-50 border border-red-200 px-4 py-3">
              <p className="text-sm text-red-700">{apiError}</p>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-5">
            <Input
              label="Email address"
              type="email"
              name="email"
              id="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={handleChange}
              error={errors.email}
              disabled={isLoading}
            />

            <Input
              label="Store subdomain"
              type="text"
              name="subdomain"
              id="subdomain"
              autoComplete="organization"
              placeholder="your-store"
              value={form.subdomain}
              onChange={handleChange}
              error={errors.subdomain}
              hint="The subdomain you chose when registering your store"
              disabled={isLoading}
            />

            <Input
              label="Password"
              type="password"
              name="password"
              id="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={form.password}
              onChange={handleChange}
              error={errors.password}
              disabled={isLoading}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isLoading}
              className="w-full mt-2"
            >
              Sign in
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-500">
            Don&apos;t have a store yet?{' '}
            <Link
              to="/register"
              className="font-medium text-primary-600 hover:text-primary-700 transition-colors"
            >
              Create your store &rarr;
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
