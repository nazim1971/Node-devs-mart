import { Button, Input } from '@mart/ui';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { getApiErrorMessage } from '../../lib/api';
import { registerMerchant } from '../../lib/auth.api';
import { useAuthStore } from '../../store/auth.store';

interface FormState {
  firstName: string;
  lastName: string;
  email: string;
  storeName: string;
  subdomain: string;
  password: string;
  confirmPassword: string;
}

interface FormErrors {
  firstName?: string;
  lastName?: string;
  email?: string;
  storeName?: string;
  subdomain?: string;
  password?: string;
  confirmPassword?: string;
}

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};

  if (!form.firstName.trim()) errors.firstName = 'First name is required';
  if (!form.lastName.trim()) errors.lastName = 'Last name is required';

  if (!form.email.trim()) {
    errors.email = 'Email is required';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
    errors.email = 'Enter a valid email address';
  }

  if (!form.storeName.trim()) {
    errors.storeName = 'Store name is required';
  } else if (form.storeName.trim().length < 2) {
    errors.storeName = 'Store name must be at least 2 characters';
  }

  if (!form.subdomain.trim()) {
    errors.subdomain = 'Subdomain is required';
  } else if (!/^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$/.test(form.subdomain)) {
    errors.subdomain =
      'Only lowercase letters, numbers, and hyphens. Must be 3–63 characters.';
  }

  if (!form.password) {
    errors.password = 'Password is required';
  } else if (form.password.length < 8) {
    errors.password = 'Password must be at least 8 characters';
  } else if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(form.password)) {
    errors.password =
      'Must contain at least one uppercase letter, one lowercase letter, and one number';
  }

  if (!form.confirmPassword) {
    errors.confirmPassword = 'Please confirm your password';
  } else if (form.password !== form.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match';
  }

  return errors;
}

/** Auto-generate a subdomain slug from a store name. */
function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
}

export function RegisterPage(): JSX.Element {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);

  const [form, setForm] = useState<FormState>({
    firstName: '',
    lastName: '',
    email: '',
    storeName: '',
    subdomain: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [apiError, setApiError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [subdomainTouched, setSubdomainTouched] = useState(false);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target;

    setForm((prev) => {
      const next = { ...prev, [name]: value };

      // Auto-fill subdomain from store name unless the user has manually edited it
      if (name === 'storeName' && !subdomainTouched) {
        next.subdomain = slugify(value);
      }
      // Normalise email and subdomain to lowercase
      if (name === 'email') next.email = value.toLowerCase();
      if (name === 'subdomain') next.subdomain = value.toLowerCase();

      return next;
    });

    if (errors[name as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
    if (apiError) setApiError('');
  }

  function handleSubdomainFocus() {
    setSubdomainTouched(true);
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
      const result = await registerMerchant({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email,
        storeName: form.storeName.trim(),
        subdomain: form.subdomain,
        password: form.password,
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
            Launch your store
            <br />
            in minutes.
          </h1>
          <p className="text-gray-400 text-base leading-relaxed max-w-sm">
            Join thousands of merchants building their branded e-commerce experience on Mart.
          </p>
        </div>

        <div className="space-y-6">
          <div className="bg-white/5 border border-white/10 rounded-xl p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 rounded-full bg-primary-500 flex items-center justify-center text-sm font-bold">
                1
              </div>
              <span className="font-medium text-sm">Sign up for free</span>
            </div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-sm font-bold text-gray-400">
                2
              </div>
              <span className="text-sm text-gray-400">Customize your storefront</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-sm font-bold text-gray-400">
                3
              </div>
              <span className="text-sm text-gray-400">Start selling</span>
            </div>
          </div>

          <p className="text-xs text-gray-500">
            No credit card required. Free plan includes 100 products & 50 orders/month.
          </p>
        </div>
      </div>

      {/* ── Right form panel ─────────────────────────────────────────────── */}
      <div className="flex-1 flex items-start justify-center px-6 py-12 bg-white overflow-y-auto">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="flex items-center gap-2 mb-8 lg:hidden">
            <div className="w-7 h-7 rounded-lg bg-primary-600 flex items-center justify-center">
              <span className="font-bold text-white text-xs">M</span>
            </div>
            <span className="font-semibold text-gray-900">Mart Platform</span>
          </div>

          <div className="mb-8">
            <h2 className="text-2xl font-bold text-gray-900">Create your store</h2>
            <p className="mt-1 text-sm text-gray-500">
              Get started with your free merchant account
            </p>
          </div>

          {apiError && (
            <div className="mb-6 rounded-md bg-red-50 border border-red-200 px-4 py-3">
              <p className="text-sm text-red-700">{apiError}</p>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            {/* Name row */}
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="First name"
                type="text"
                name="firstName"
                id="firstName"
                autoComplete="given-name"
                placeholder="John"
                value={form.firstName}
                onChange={handleChange}
                error={errors.firstName}
                disabled={isLoading}
              />
              <Input
                label="Last name"
                type="text"
                name="lastName"
                id="lastName"
                autoComplete="family-name"
                placeholder="Doe"
                value={form.lastName}
                onChange={handleChange}
                error={errors.lastName}
                disabled={isLoading}
              />
            </div>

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
              label="Store name"
              type="text"
              name="storeName"
              id="storeName"
              autoComplete="organization"
              placeholder="Acme Store"
              value={form.storeName}
              onChange={handleChange}
              error={errors.storeName}
              disabled={isLoading}
            />

            <div>
              <Input
                label="Store subdomain"
                type="text"
                name="subdomain"
                id="subdomain"
                placeholder="acme-store"
                value={form.subdomain}
                onChange={handleChange}
                onFocus={handleSubdomainFocus}
                error={errors.subdomain}
                disabled={isLoading}
              />
              {!errors.subdomain && form.subdomain && (
                <p className="mt-1 text-xs text-gray-400">
                  Your store will live at{' '}
                  <span className="font-medium text-gray-700 font-mono">
                    {form.subdomain}.mart.dev
                  </span>
                </p>
              )}
            </div>

            <Input
              label="Password"
              type="password"
              name="password"
              id="password"
              autoComplete="new-password"
              placeholder="Min. 8 characters"
              value={form.password}
              onChange={handleChange}
              error={errors.password}
              hint="Must include uppercase, lowercase, and a number"
              disabled={isLoading}
            />

            <Input
              label="Confirm password"
              type="password"
              name="confirmPassword"
              id="confirmPassword"
              autoComplete="new-password"
              placeholder="••••••••"
              value={form.confirmPassword}
              onChange={handleChange}
              error={errors.confirmPassword}
              disabled={isLoading}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isLoading}
              className="w-full mt-2"
            >
              Create store
            </Button>

            <p className="text-center text-xs text-gray-400 mt-2">
              By creating an account you agree to our{' '}
              <span className="text-gray-600 underline cursor-pointer">Terms of Service</span>
              {' & '}
              <span className="text-gray-600 underline cursor-pointer">Privacy Policy</span>
            </p>
          </form>

          <p className="mt-6 text-center text-sm text-gray-500">
            Already have a store?{' '}
            <Link
              to="/login"
              className="font-medium text-primary-600 hover:text-primary-700 transition-colors"
            >
              Sign in &rarr;
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
