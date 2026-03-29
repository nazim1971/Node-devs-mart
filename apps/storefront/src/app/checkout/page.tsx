'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import type { CartLineItem } from '../_providers/CartProvider';
import { useCart } from '../_providers/CartProvider';

// ── Constants ─────────────────────────────────────────────────────────────────

const SHIPPING_OPTIONS = [
  { id: 'standard', label: 'Standard shipping', description: '5 – 7 business days', price: 5.0 },
  { id: 'express', label: 'Express shipping', description: '1 – 2 business days', price: 15.0 },
] as const;

type ShippingMethod = (typeof SHIPPING_OPTIONS)[number]['id'];

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtPrice(value: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
}

// ── Step definitions ──────────────────────────────────────────────────────────

type Step = 1 | 2 | 3 | 4 | 5;

const STEP_LABELS: Record<Step, string> = {
  1: 'Review',
  2: 'Shipping info',
  3: 'Shipping method',
  4: 'Place order',
  5: 'Confirmation',
};

// ── Address form data ─────────────────────────────────────────────────────────

interface AddressForm {
  firstName: string;
  lastName: string;
  email: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

const EMPTY_ADDRESS: AddressForm = {
  firstName: '',
  lastName: '',
  email: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'US',
};

// ── API checkout call ─────────────────────────────────────────────────────────

interface CheckoutResponseDto {
  orderId: string;
  orderNumber: string;
  status: string;
  totalAmount: number;
  currency: string;
}

async function placeOrder({
  apiUrl,
  tenantId,
  customerToken,
  cartId,
  address,
  shippingMethod,
  isGuest,
}: {
  apiUrl: string;
  tenantId: string;
  customerToken: string | null;
  cartId: string;
  address: AddressForm;
  shippingMethod: ShippingMethod;
  isGuest: boolean;
}): Promise<CheckoutResponseDto> {
  const base = apiUrl.replace(/\/$/, '');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-tenant-id': tenantId,
  };
  if (customerToken) {
    headers['Authorization'] = `Bearer ${customerToken}`;
  } else {
    headers['x-cart-id'] = cartId;
  }

  const body: Record<string, unknown> = {
    shippingAddress: {
      firstName: address.firstName,
      lastName: address.lastName,
      addressLine1: address.addressLine1,
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      country: address.country,
    },
    shippingMethod,
  };

  if (isGuest) {
    body['guestEmail'] = address.email;
    body['guestFirstName'] = address.firstName;
    body['guestLastName'] = address.lastName;
    body['guestCartId'] = cartId;
  }

  const res = await fetch(`${base}/v1/orders/checkout`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(err.message ?? `Checkout failed (${res.status})`);
  }

  return res.json() as Promise<CheckoutResponseDto>;
}

// ── Step 1: Cart review ───────────────────────────────────────────────────────

function Step1Review({
  items,
  subtotal,
  onNext,
}: {
  items: CartLineItem[];
  subtotal: number;
  onNext: () => void;
}): JSX.Element {
  if (items.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-gray-500">Your cart is empty.</p>
        <Link href="/" className="mt-4 inline-block text-primary-600 hover:underline">
          Continue shopping
        </Link>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Review your items</h2>
      <ul className="divide-y divide-gray-100">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-4 py-4">
            <div className="h-14 w-14 flex-shrink-0 overflow-hidden rounded-lg border border-gray-100 bg-gray-50">
              {item.thumbnail ? (
                <Image
                  src={item.thumbnail}
                  alt={item.title}
                  width={56}
                  height={56}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center text-gray-300">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                      d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159"
                    />
                  </svg>
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{item.title}</p>
              {Object.entries(item.options ?? {}).length > 0 && (
                <p className="text-xs text-gray-500">
                  {Object.entries(item.options).map(([k, v]) => `${k}: ${v}`).join(' · ')}
                </p>
              )}
              <p className="text-xs text-gray-500">Qty: {item.quantity}</p>
            </div>
            <p className="text-sm font-semibold text-gray-900">
              {fmtPrice(item.price * item.quantity)}
            </p>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex justify-between border-t border-gray-100 pt-4 text-sm">
        <span className="font-medium text-gray-500">Subtotal</span>
        <span className="font-bold text-gray-900">{fmtPrice(subtotal)}</span>
      </div>

      <div className="mt-6">
        <button
          type="button"
          onClick={onNext}
          className="w-full rounded-lg bg-primary-600 px-6 py-3 text-sm font-semibold text-white hover:bg-primary-700 transition-colors"
        >
          Continue to shipping →
        </button>
      </div>
    </div>
  );
}

// ── Step 2: Shipping info ─────────────────────────────────────────────────────

function Step2ShippingInfo({
  form,
  isGuest,
  onChange,
  onNext,
  onBack,
}: {
  form: AddressForm;
  isGuest: boolean;
  onChange: (field: keyof AddressForm, value: string) => void;
  onNext: () => void;
  onBack: () => void;
}): JSX.Element {
  function handleSubmit(e: React.FormEvent): void {
    e.preventDefault();
    onNext();
  }

  const input =
    'block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm placeholder-gray-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500';
  const label = 'block text-xs font-medium text-gray-700 mb-1';

  return (
    <form onSubmit={handleSubmit} noValidate>
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Shipping information</h2>

      {/* Guest email — only shown when not logged in */}
      {isGuest && (
        <div className="mb-4">
          <label htmlFor="email" className={label}>
            Email address <span className="text-red-500">*</span>
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            className={input}
            value={form.email}
            onChange={(e) => onChange('email', e.target.value)}
            placeholder="you@example.com"
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 mb-3">
        <div>
          <label htmlFor="firstName" className={label}>
            First name <span className="text-red-500">*</span>
          </label>
          <input
            id="firstName"
            type="text"
            required
            autoComplete="given-name"
            className={input}
            value={form.firstName}
            onChange={(e) => onChange('firstName', e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="lastName" className={label}>
            Last name <span className="text-red-500">*</span>
          </label>
          <input
            id="lastName"
            type="text"
            required
            autoComplete="family-name"
            className={input}
            value={form.lastName}
            onChange={(e) => onChange('lastName', e.target.value)}
          />
        </div>
      </div>

      <div className="mb-3">
        <label htmlFor="addressLine1" className={label}>
          Address <span className="text-red-500">*</span>
        </label>
        <input
          id="addressLine1"
          type="text"
          required
          autoComplete="address-line1"
          className={input}
          value={form.addressLine1}
          onChange={(e) => onChange('addressLine1', e.target.value)}
          placeholder="123 Main St"
        />
      </div>

      <div className="mb-3">
        <label htmlFor="addressLine2" className={label}>
          Apartment, suite, etc.
        </label>
        <input
          id="addressLine2"
          type="text"
          autoComplete="address-line2"
          className={input}
          value={form.addressLine2}
          onChange={(e) => onChange('addressLine2', e.target.value)}
          placeholder="Apt 4B (optional)"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 mb-3">
        <div>
          <label htmlFor="city" className={label}>
            City <span className="text-red-500">*</span>
          </label>
          <input
            id="city"
            type="text"
            required
            autoComplete="address-level2"
            className={input}
            value={form.city}
            onChange={(e) => onChange('city', e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="state" className={label}>
            State / Province <span className="text-red-500">*</span>
          </label>
          <input
            id="state"
            type="text"
            required
            autoComplete="address-level1"
            className={input}
            value={form.state}
            onChange={(e) => onChange('state', e.target.value)}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div>
          <label htmlFor="postalCode" className={label}>
            Postal code <span className="text-red-500">*</span>
          </label>
          <input
            id="postalCode"
            type="text"
            required
            autoComplete="postal-code"
            className={input}
            value={form.postalCode}
            onChange={(e) => onChange('postalCode', e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="country" className={label}>
            Country <span className="text-red-500">*</span>
          </label>
          <input
            id="country"
            type="text"
            required
            autoComplete="country"
            maxLength={2}
            className={input}
            value={form.country}
            onChange={(e) => onChange('country', e.target.value.toUpperCase())}
            placeholder="US"
          />
        </div>
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex-1 rounded-lg border border-gray-300 px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          ← Back
        </button>
        <button
          type="submit"
          className="flex-1 rounded-lg bg-primary-600 px-6 py-3 text-sm font-semibold text-white hover:bg-primary-700 transition-colors"
        >
          Continue →
        </button>
      </div>
    </form>
  );
}

// ── Step 3: Shipping method ───────────────────────────────────────────────────

function Step3ShippingMethod({
  selected,
  onSelect,
  onNext,
  onBack,
}: {
  selected: ShippingMethod;
  onSelect: (method: ShippingMethod) => void;
  onNext: () => void;
  onBack: () => void;
}): JSX.Element {
  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Choose shipping method</h2>
      <fieldset>
        <legend className="sr-only">Shipping method</legend>
        <div className="space-y-3">
          {SHIPPING_OPTIONS.map((opt) => (
            <label
              key={opt.id}
              htmlFor={`ship-${opt.id}`}
              className={[
                'flex cursor-pointer items-center justify-between rounded-xl border-2 p-4 transition-colors',
                selected === opt.id
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-gray-200 hover:border-gray-300',
              ].join(' ')}
            >
              <div className="flex items-center gap-3">
                <input
                  id={`ship-${opt.id}`}
                  type="radio"
                  name="shippingMethod"
                  value={opt.id}
                  checked={selected === opt.id}
                  onChange={() => onSelect(opt.id)}
                  className="h-4 w-4 text-primary-600 accent-primary-600"
                />
                <div>
                  <p className="text-sm font-medium text-gray-900">{opt.label}</p>
                  <p className="text-xs text-gray-500">{opt.description}</p>
                </div>
              </div>
              <span className="text-sm font-semibold text-gray-900">{fmtPrice(opt.price)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex-1 rounded-lg border border-gray-300 px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          ← Back
        </button>
        <button
          type="button"
          onClick={onNext}
          className="flex-1 rounded-lg bg-primary-600 px-6 py-3 text-sm font-semibold text-white hover:bg-primary-700 transition-colors"
        >
          Continue →
        </button>
      </div>
    </div>
  );
}

// ── Step 4: Place order ───────────────────────────────────────────────────────

function Step4PlaceOrder({
  items,
  address,
  shippingMethod,
  subtotal,
  onPlace,
  onBack,
  error,
  placing,
}: {
  items: CartLineItem[];
  address: AddressForm;
  shippingMethod: ShippingMethod;
  subtotal: number;
  onPlace: () => void;
  onBack: () => void;
  error: string | null;
  placing: boolean;
}): JSX.Element {
  const shippingCost =
    SHIPPING_OPTIONS.find((o) => o.id === shippingMethod)?.price ?? 5;
  const total = subtotal + shippingCost;

  return (
    <div>
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Review & place order</h2>

      {/* Address summary */}
      <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 mb-4 text-sm">
        <div className="flex items-center justify-between mb-2">
          <span className="font-medium text-gray-700">Shipping to</span>
        </div>
        <p className="text-gray-900">
          {address.firstName} {address.lastName}
        </p>
        <p className="text-gray-600">{address.addressLine1}</p>
        {address.addressLine2 && <p className="text-gray-600">{address.addressLine2}</p>}
        <p className="text-gray-600">
          {address.city}, {address.state} {address.postalCode}
        </p>
        <p className="text-gray-600">{address.country}</p>
      </div>

      {/* Items summary */}
      <ul className="mb-4 space-y-2">
        {items.map((item) => (
          <li key={item.id} className="flex justify-between text-sm">
            <span className="text-gray-700 truncate max-w-[14rem]">
              {item.title}{' '}
              <span className="text-gray-400">× {item.quantity}</span>
            </span>
            <span className="font-medium text-gray-900">
              {fmtPrice(item.price * item.quantity)}
            </span>
          </li>
        ))}
      </ul>

      {/* Price breakdown */}
      <dl className="border-t border-gray-100 pt-3 space-y-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-gray-500">Subtotal</dt>
          <dd className="text-gray-900">{fmtPrice(subtotal)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-gray-500">
            {SHIPPING_OPTIONS.find((o) => o.id === shippingMethod)?.label}
          </dt>
          <dd className="text-gray-900">{fmtPrice(shippingCost)}</dd>
        </div>
        <div className="flex justify-between font-bold text-base border-t border-gray-200 pt-2">
          <dt className="text-gray-900">Total</dt>
          <dd className="text-gray-900">{fmtPrice(total)}</dd>
        </div>
      </dl>

      {/* Payment placeholder */}
      <div className="mt-4 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-4 text-center text-sm text-gray-400">
        <p>💳 Payment integration — Stripe / SSLCommerz (Step 12)</p>
        <p className="text-xs mt-1">Clicking "Place Order" will submit without payment for now.</p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={onBack}
          disabled={placing}
          className="flex-1 rounded-lg border border-gray-300 px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 transition-colors"
        >
          ← Back
        </button>
        <button
          type="button"
          onClick={onPlace}
          disabled={placing}
          className="flex-1 rounded-lg bg-primary-600 px-6 py-3 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-60 transition-colors"
        >
          {placing ? 'Placing order…' : `Place order · ${fmtPrice(total)}`}
        </button>
      </div>
    </div>
  );
}

// ── Step 5: Confirmation ──────────────────────────────────────────────────────

function Step5Confirmation({
  orderNumber,
  email,
}: {
  orderNumber: string;
  email: string;
}): JSX.Element {
  return (
    <div className="py-8 text-center">
      {/* Success icon */}
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
        <svg
          className="h-8 w-8 text-green-600"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </div>

      <h2 className="mt-6 text-2xl font-bold text-gray-900">Order placed!</h2>
      <p className="mt-2 text-gray-500">
        Thank you for your purchase. Your order number is:
      </p>
      <p className="mt-1 text-xl font-mono font-bold text-primary-700">{orderNumber}</p>
      {email && (
        <p className="mt-3 text-sm text-gray-400">
          A confirmation will be sent to <span className="font-medium">{email}</span>.
        </p>
      )}

      <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
        <Link
          href="/"
          className="rounded-lg border border-gray-300 px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          Continue shopping
        </Link>
      </div>
    </div>
  );
}

// ── Step progress indicator ───────────────────────────────────────────────────

function StepIndicator({ current }: { current: Step }): JSX.Element {
  const steps: Step[] = [1, 2, 3, 4];
  return (
    <nav aria-label="Checkout progress" className="mb-8">
      <ol className="flex items-center">
        {steps.map((step, idx) => {
          const done = current > step;
          const active = current === step;
          return (
            <li key={step} className="flex items-center flex-1">
              <div className="flex items-center gap-2">
                <span
                  className={[
                    'flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold border-2',
                    done
                      ? 'border-primary-600 bg-primary-600 text-white'
                      : active
                      ? 'border-primary-600 bg-white text-primary-600'
                      : 'border-gray-300 bg-white text-gray-400',
                  ].join(' ')}
                >
                  {done ? (
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  ) : (
                    step
                  )}
                </span>
                <span
                  className={[
                    'hidden sm:block text-xs font-medium',
                    active ? 'text-primary-600' : done ? 'text-primary-500' : 'text-gray-400',
                  ].join(' ')}
                >
                  {STEP_LABELS[step]}
                </span>
              </div>
              {idx < steps.length - 1 && (
                <div
                  className={[
                    'flex-1 h-0.5 mx-2',
                    done ? 'bg-primary-500' : 'bg-gray-200',
                  ].join(' ')}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// ── Main checkout page ────────────────────────────────────────────────────────

export default function CheckoutPage(): JSX.Element {
  const router = useRouter();
  const { items, subtotal, isLoading, customerToken, cartId, tenantId, apiUrl } = useCart();

  const [step, setStep] = useState<Step>(1);
  const [address, setAddress] = useState<AddressForm>(EMPTY_ADDRESS);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('standard');
  const [placing, setPlacing] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState('');

  const isGuest = !customerToken;

  function handleAddressChange(field: keyof AddressForm, value: string): void {
    setAddress((prev) => ({ ...prev, [field]: value }));
  }

  function next(): void {
    setStep((s) => (s < 5 ? ((s + 1) as Step) : s));
  }
  function back(): void {
    setStep((s) => (s > 1 ? ((s - 1) as Step) : s));
  }

  async function handlePlaceOrder(): Promise<void> {
    setCheckoutError(null);
    setPlacing(true);
    try {
      const result = await placeOrder({
        apiUrl,
        tenantId,
        customerToken,
        cartId,
        address,
        shippingMethod,
        isGuest,
      });
      setOrderNumber(result.orderNumber);
      setStep(5);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setPlacing(false);
    }
  }

  // ── Loading ──────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  // ── Redirect if cart is empty (and not on confirmation step) ─────────────

  if (items.length === 0 && step !== 5) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-gray-500">Your cart is empty.</p>
        <button
          type="button"
          onClick={() => router.push('/')}
          className="mt-4 text-primary-600 hover:underline text-sm"
        >
          Start shopping
        </button>
      </div>
    );
  }

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Checkout</h1>

      {/* Progress bar — hidden on confirmation */}
      {step < 5 && <StepIndicator current={step} />}

      {step === 1 && (
        <Step1Review
          items={items}
          subtotal={subtotal}
          onNext={next}
        />
      )}

      {step === 2 && (
        <Step2ShippingInfo
          form={address}
          isGuest={isGuest}
          onChange={handleAddressChange}
          onNext={next}
          onBack={back}
        />
      )}

      {step === 3 && (
        <Step3ShippingMethod
          selected={shippingMethod}
          onSelect={setShippingMethod}
          onNext={next}
          onBack={back}
        />
      )}

      {step === 4 && (
        <Step4PlaceOrder
          items={items}
          address={address}
          shippingMethod={shippingMethod}
          subtotal={subtotal}
          onPlace={() => void handlePlaceOrder()}
          onBack={back}
          error={checkoutError}
          placing={placing}
        />
      )}

      {step === 5 && (
        <Step5Confirmation
          orderNumber={orderNumber}
          email={isGuest ? address.email : ''}
        />
      )}
    </div>
  );
}
