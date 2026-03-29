import { isAxiosError } from 'axios';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import type { CreateDiscountPayload, DiscountAppliesTo, DiscountType } from '../../lib/discounts.api';
import { discountsApi } from '../../lib/discounts.api';

// ── Types ─────────────────────────────────────────────────────────────────────

interface DiscountFormState {
  code: string;
  type: DiscountType;
  value: string;
  minOrderAmount: string;
  maxDiscountAmount: string;
  usageLimit: string;
  perCustomerLimit: string;
  isActive: boolean;
  startsAt: string;
  endsAt: string;
  appliesTo: DiscountAppliesTo;
  appliesToIds: string; // comma-separated UUIDs
  bxgyBuy: string;
  bxgyGet: string;
}

const DEFAULT_STATE: DiscountFormState = {
  code: '',
  type: 'PERCENTAGE',
  value: '',
  minOrderAmount: '',
  maxDiscountAmount: '',
  usageLimit: '',
  perCustomerLimit: '',
  isActive: true,
  startsAt: '',
  endsAt: '',
  appliesTo: 'ORDER',
  appliesToIds: '',
  bxgyBuy: '2',
  bxgyGet: '1',
};

// ── Page component ────────────────────────────────────────────────────────────

export function DiscountFormPage(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEdit = !!id;

  const [form, setForm] = useState<DiscountFormState>(DEFAULT_STATE);
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load existing discount for edit mode
  useEffect(() => {
    if (!id) return;
    void (async () => {
      try {
        const d = await discountsApi.get(id);
        setForm({
          code: d.code ?? '',
          type: d.type,
          value: String(d.value),
          minOrderAmount: d.minOrderAmount != null ? String(d.minOrderAmount) : '',
          maxDiscountAmount: d.maxDiscountAmount != null ? String(d.maxDiscountAmount) : '',
          usageLimit: d.usageLimit != null ? String(d.usageLimit) : '',
          perCustomerLimit: d.perCustomerLimit != null ? String(d.perCustomerLimit) : '',
          isActive: d.isActive,
          startsAt: d.startsAt ? d.startsAt.slice(0, 16) : '', // datetime-local format
          endsAt: d.endsAt ? d.endsAt.slice(0, 16) : '',
          appliesTo: d.appliesTo,
          appliesToIds: d.appliesToIds.join(', '),
          bxgyBuy: String((d.ruleConfig as { buy_quantity?: number }).buy_quantity ?? 2),
          bxgyGet: String((d.ruleConfig as { get_quantity?: number }).get_quantity ?? 1),
        });
      } catch {
        setError('Failed to load discount.');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const set = (field: keyof DiscountFormState, value: string | boolean) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    // Parse appliesToIds
    const appliesToIds = form.appliesToIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    // Build ruleConfig
    const ruleConfig: Record<string, unknown> =
      form.type === 'BXGY'
        ? { buy_quantity: parseInt(form.bxgyBuy, 10), get_quantity: parseInt(form.bxgyGet, 10) }
        : {};

    const payload: CreateDiscountPayload = {
      code: form.code.trim() || undefined,
      type: form.type,
      value: parseFloat(form.value) || 0,
      minOrderAmount: form.minOrderAmount ? parseFloat(form.minOrderAmount) : undefined,
      maxDiscountAmount: form.maxDiscountAmount ? parseFloat(form.maxDiscountAmount) : undefined,
      usageLimit: form.usageLimit ? parseInt(form.usageLimit, 10) : undefined,
      perCustomerLimit: form.perCustomerLimit ? parseInt(form.perCustomerLimit, 10) : undefined,
      isActive: form.isActive,
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : undefined,
      endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : undefined,
      appliesTo: form.appliesTo,
      appliesToIds,
      ruleConfig,
    };

    try {
      if (isEdit && id) {
        await discountsApi.update(id, payload);
      } else {
        await discountsApi.create(payload);
      }
      navigate('/discounts');
    } catch (err) {
      const msg = isAxiosError(err)
        ? (err.response?.data?.message as string | string[] | undefined)
        : null;
      setError(Array.isArray(msg) ? msg.join(', ') : (msg ?? 'Save failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48 text-sm text-gray-500">
        Loading...
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-gray-900">
          {isEdit ? 'Edit Discount' : 'New Discount'}
        </h1>
        <p className="text-sm text-gray-500 mt-0.5">
          {isEdit
            ? 'Update the discount rule. Changes take effect immediately.'
            : 'Create a coupon code or an automatic promotion rule.'}
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
        {/* ── Basic settings card ─────────────────────────────────────────────── */}
        <Card title="Basic Settings">
          {/* Coupon code */}
          <Field
            label="Coupon Code"
            hint="Leave empty to create an automatic discount (no code required at checkout)."
          >
            <input
              type="text"
              value={form.code}
              onChange={(e) => set('code', e.target.value.toUpperCase())}
              placeholder="e.g. SUMMER20"
              className={inputClass}
              maxLength={100}
            />
          </Field>

          {/* Type */}
          <Field label="Discount Type">
            <select
              value={form.type}
              onChange={(e) => set('type', e.target.value)}
              className={inputClass}
            >
              <option value="PERCENTAGE">Percentage Off (%)</option>
              <option value="FIXED_AMOUNT">Fixed Amount Off ($)</option>
              <option value="FREE_SHIPPING">Free Shipping</option>
              <option value="BXGY">Buy X Get Y Free</option>
            </select>
          </Field>

          {/* Value (not shown for FREE_SHIPPING and BXGY) */}
          {form.type !== 'FREE_SHIPPING' && form.type !== 'BXGY' && (
            <Field
              label={form.type === 'PERCENTAGE' ? 'Discount Percentage' : 'Discount Amount'}
            >
              <div className="relative">
                {form.type === 'FIXED_AMOUNT' && (
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                )}
                <input
                  type="number"
                  value={form.value}
                  onChange={(e) => set('value', e.target.value)}
                  min={0}
                  max={form.type === 'PERCENTAGE' ? 100 : undefined}
                  step={form.type === 'PERCENTAGE' ? 1 : 0.01}
                  placeholder={form.type === 'PERCENTAGE' ? '20' : '10.00'}
                  className={form.type === 'FIXED_AMOUNT' ? `${inputClass} pl-7` : inputClass}
                  required
                />
                {form.type === 'PERCENTAGE' && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">%</span>
                )}
              </div>
            </Field>
          )}

          {/* BXGY config */}
          {form.type === 'BXGY' && (
            <div className="grid grid-cols-2 gap-4">
              <Field label="Buy Quantity">
                <input
                  type="number"
                  value={form.bxgyBuy}
                  onChange={(e) => set('bxgyBuy', e.target.value)}
                  min={1}
                  className={inputClass}
                  required
                />
              </Field>
              <Field label="Get Quantity (Free)">
                <input
                  type="number"
                  value={form.bxgyGet}
                  onChange={(e) => set('bxgyGet', e.target.value)}
                  min={1}
                  className={inputClass}
                  required
                />
              </Field>
            </div>
          )}

          {/* Status toggle */}
          <div className="flex items-center justify-between py-2">
            <div>
              <p className="text-sm font-medium text-gray-700">Active</p>
              <p className="text-xs text-gray-500">Inactive discounts cannot be applied at checkout.</p>
            </div>
            <button
              type="button"
              onClick={() => set('isActive', !form.isActive)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${
                form.isActive ? 'bg-primary-600' : 'bg-gray-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  form.isActive ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </Card>

        {/* ── Conditions card ──────────────────────────────────────────────────── */}
        <Card title="Conditions">
          <Field
            label="Minimum Order Amount"
            hint="Cart subtotal must reach this amount before the discount applies."
          >
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
              <input
                type="number"
                value={form.minOrderAmount}
                onChange={(e) => set('minOrderAmount', e.target.value)}
                min={0}
                step={0.01}
                placeholder="No minimum"
                className={`${inputClass} pl-7`}
              />
            </div>
          </Field>

          {form.type === 'PERCENTAGE' && (
            <Field
              label="Maximum Discount Amount"
              hint="Cap the discount at this amount (e.g. 20% off but no more than $50)."
            >
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                <input
                  type="number"
                  value={form.maxDiscountAmount}
                  onChange={(e) => set('maxDiscountAmount', e.target.value)}
                  min={0}
                  step={0.01}
                  placeholder="No cap"
                  className={`${inputClass} pl-7`}
                />
              </div>
            </Field>
          )}

          {/* Applies to */}
          <Field label="Applies To">
            <select
              value={form.appliesTo}
              onChange={(e) => set('appliesTo', e.target.value as DiscountAppliesTo)}
              className={inputClass}
            >
              <option value="ORDER">Entire Order</option>
              <option value="PRODUCT">Specific Products</option>
              <option value="CATEGORY">Specific Categories</option>
            </select>
          </Field>

          {form.appliesTo !== 'ORDER' && (
            <Field
              label={form.appliesTo === 'PRODUCT' ? 'Product IDs' : 'Category IDs'}
              hint="Comma-separated UUIDs. Leave empty to apply to all."
            >
              <textarea
                value={form.appliesToIds}
                onChange={(e) => set('appliesToIds', e.target.value)}
                placeholder="e.g. 550e8400-..., 6ba7b810-..."
                rows={2}
                className={`${inputClass} resize-none`}
              />
            </Field>
          )}
        </Card>

        {/* ── Usage limits card ────────────────────────────────────────────────── */}
        <Card title="Usage Limits">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Total Uses Allowed" hint="Leave blank for unlimited.">
              <input
                type="number"
                value={form.usageLimit}
                onChange={(e) => set('usageLimit', e.target.value)}
                min={1}
                placeholder="Unlimited"
                className={inputClass}
              />
            </Field>
            <Field label="Uses Per Customer" hint="Leave blank for unlimited.">
              <input
                type="number"
                value={form.perCustomerLimit}
                onChange={(e) => set('perCustomerLimit', e.target.value)}
                min={1}
                placeholder="Unlimited"
                className={inputClass}
              />
            </Field>
          </div>
        </Card>

        {/* ── Schedule card ────────────────────────────────────────────────────── */}
        <Card
          title="Schedule"
          subtitle="Set a time window for flash sales. Leave blank for no expiry."
        >
          <div className="grid grid-cols-2 gap-4">
            <Field label="Start Date / Time">
              <input
                type="datetime-local"
                value={form.startsAt}
                onChange={(e) => set('startsAt', e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="End Date / Time">
              <input
                type="datetime-local"
                value={form.endsAt}
                onChange={(e) => set('endsAt', e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </Card>

        {/* ── Actions ──────────────────────────────────────────────────────────── */}
        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-60"
          >
            {submitting ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Discount'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/discounts')}
            className="px-5 py-2.5 border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

// ── UI atoms ──────────────────────────────────────────────────────────────────

const inputClass =
  'block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500';

function Card({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}): JSX.Element {
  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="px-5 py-4 border-b border-gray-100">
        <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
        {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      <div className="px-5 py-4 space-y-4">{children}</div>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}): JSX.Element {
  return (
    <div className="space-y-1">
      <label className="block text-sm font-medium text-gray-700">{label}</label>
      {children}
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}
