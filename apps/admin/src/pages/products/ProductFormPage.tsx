import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { RichTextEditor } from '../../components/editor/RichTextEditor';
import { getApiErrorMessage } from '../../lib/api';
import { categoriesApi } from '../../lib/categories.api';
import type {
  CreateVariantPayload,
  Product,
  ProductImage,
  UpdateVariantPayload,
} from '../../lib/products.api';
import { productsApi } from '../../lib/products.api';

// ── Slug helper ───────────────────────────────────────────────────────────────
function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

// ── Variant row ───────────────────────────────────────────────────────────────

interface VariantDraft extends CreateVariantPayload {
  _key: string;
  id?: string;
  optionsText: string; // JSON text for the options field
}

interface VariantRowProps {
  draft: VariantDraft;
  index: number;
  onChange: (index: number, patch: Partial<VariantDraft>) => void;
  onRemove: (index: number) => void;
}

function VariantRow({ draft, index, onChange, onRemove }: VariantRowProps) {
  return (
    <div className="grid grid-cols-12 gap-2 items-start p-3 border border-gray-200 rounded-lg bg-gray-50">
      {/* Title */}
      <div className="col-span-3">
        <label className="block text-xs font-medium text-gray-600 mb-1">Title *</label>
        <input
          type="text"
          value={draft.title}
          onChange={(e) => onChange(index, { title: e.target.value })}
          placeholder="e.g. Large / Red"
          className="input text-sm w-full"
        />
      </div>

      {/* SKU */}
      <div className="col-span-2">
        <label className="block text-xs font-medium text-gray-600 mb-1">SKU</label>
        <input
          type="text"
          value={draft.sku ?? ''}
          onChange={(e) => onChange(index, { sku: e.target.value || undefined })}
          placeholder="SKU"
          className="input text-sm w-full"
        />
      </div>

      {/* Price */}
      <div className="col-span-2">
        <label className="block text-xs font-medium text-gray-600 mb-1">Price *</label>
        <input
          type="number"
          min="0"
          step="0.01"
          value={draft.price}
          onChange={(e) => onChange(index, { price: parseFloat(e.target.value) || 0 })}
          className="input text-sm w-full"
        />
      </div>

      {/* Stock */}
      <div className="col-span-2">
        <label className="block text-xs font-medium text-gray-600 mb-1">Stock *</label>
        <input
          type="number"
          min="0"
          step="1"
          value={draft.stock}
          onChange={(e) => onChange(index, { stock: parseInt(e.target.value, 10) || 0 })}
          className="input text-sm w-full"
        />
      </div>

      {/* Options JSON */}
      <div className="col-span-2">
        <label className="block text-xs font-medium text-gray-600 mb-1">Options (JSON)</label>
        <input
          type="text"
          value={draft.optionsText}
          onChange={(e) => onChange(index, { optionsText: e.target.value })}
          placeholder='{"size":"L"}'
          className="input text-sm w-full font-mono"
        />
      </div>

      {/* Remove */}
      <div className="col-span-1 flex items-end justify-end pb-0.5">
        <button
          type="button"
          onClick={() => onRemove(index)}
          className="p-1.5 text-red-400 hover:text-red-600 rounded hover:bg-red-50 transition-colors mt-5"
          title="Remove variant"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

// ── Image section ─────────────────────────────────────────────────────────────

interface ImageSectionProps {
  productId: string | null;
  images: ProductImage[];
  onImagesChange: (images: ProductImage[]) => void;
}

function ImageSection({ productId, images, onImagesChange }: ImageSectionProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (file: File) => {
    if (!productId) return;
    setUploading(true);
    setUploadError('');
    try {
      const updated = await productsApi.uploadImage(productId, file);
      onImagesChange(updated.images);
    } catch (err) {
      setUploadError(getApiErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleReorder = async (from: number, to: number) => {
    if (!productId) return;
    const reordered = [...images];
    const moved = reordered.splice(from, 1)[0];
    if (!moved) return;
    reordered.splice(to, 0, moved);
    const withOrder = reordered.map((img, i) => ({ ...img, sort_order: i }));
    onImagesChange(withOrder);
    try {
      const updated = await productsApi.updateImages(
        productId,
        withOrder.map((img) => ({ id: img.id, sortOrder: img.sort_order })),
      );
      onImagesChange(updated.images);
    } catch {
      // revert on error
      onImagesChange(images);
    }
  };

  const handleDelete = async (imgId: string) => {
    if (!productId) return;
    const remaining = images
      .filter((img) => img.id !== imgId)
      .map((img, i) => ({ id: img.id, sortOrder: i }));
    try {
      const updated = await productsApi.updateImages(productId, remaining);
      onImagesChange(updated.images);
    } catch (err) {
      setUploadError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-3">
      {/* Upload zone */}
      <div
        className={[
          'border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors',
          productId
            ? 'border-gray-300 hover:border-primary-400'
            : 'border-gray-200 cursor-not-allowed opacity-50',
        ].join(' ')}
        onClick={() => productId && inputRef.current?.click()}
      >
        {uploading ? (
          <p className="text-sm text-gray-500">Uploading…</p>
        ) : (
          <p className="text-sm text-gray-400">
            {productId ? 'Click to upload image' : 'Save the product first to upload images'}
          </p>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUpload(f);
          e.target.value = '';
        }}
      />

      {uploadError && <p className="text-sm text-red-600">{uploadError}</p>}

      {/* Image list */}
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {images.map((img, i) => (
            <div key={img.id} className="relative group">
              <img
                src={img.url}
                alt={img.alt_text ?? ''}
                className="w-full aspect-square object-cover rounded-lg border border-gray-200"
              />
              {/* Reorder arrows */}
              <div className="absolute inset-x-0 top-1 flex justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                {i > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleReorder(i, i - 1)}
                    className="bg-white/90 rounded px-1 text-xs shadow"
                    title="Move left"
                  >
                    ←
                  </button>
                )}
                {i < images.length - 1 && (
                  <button
                    type="button"
                    onClick={() => void handleReorder(i, i + 1)}
                    className="bg-white/90 rounded px-1 text-xs shadow"
                    title="Move right"
                  >
                    →
                  </button>
                )}
              </div>
              {/* Delete */}
              <button
                type="button"
                onClick={() => void handleDelete(img.id)}
                className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-5 h-5 text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow"
                title="Delete image"
              >
                ✕
              </button>
              {i === 0 && (
                <span className="absolute bottom-1 left-1 bg-black/50 text-white text-[10px] px-1 rounded">
                  Main
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main form ─────────────────────────────────────────────────────────────────

function newVariantDraft(): VariantDraft {
  return {
    _key: Math.random().toString(36).slice(2),
    title: '',
    price: 0,
    stock: 0,
    optionsText: '',
  };
}

function variantToPayload(d: VariantDraft): UpdateVariantPayload {
  let options: Record<string, string> | undefined;
  if (d.optionsText.trim()) {
    try {
      options = JSON.parse(d.optionsText) as Record<string, string>;
    } catch {
      options = undefined;
    }
  }
  return {
    ...(d.id ? { id: d.id } : {}),
    title: d.title,
    sku: d.sku,
    price: d.price,
    stock: d.stock,
    weight: d.weight,
    options,
  };
}

export function ProductFormPage(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditing = Boolean(id);

  // ── State ─────────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [product, setProduct] = useState<Product | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [comparePrice, setComparePrice] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [stock, setStock] = useState('0');
  const [weight, setWeight] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [images, setImages] = useState<ProductImage[]>([]);

  // Category options
  const [categoryOptions, setCategoryOptions] = useState<{ id: string; name: string }[]>([]);

  // ── Load category options ─────────────────────────────────────────────────
  useEffect(() => {
    categoriesApi.getTree().then((tree) => {
      const flat: { id: string; name: string }[] = [];
      const walk = (nodes: typeof tree) => {
        for (const n of nodes) {
          flat.push({ id: n.id, name: n.name });
          walk(n.children);
        }
      };
      walk(tree);
      setCategoryOptions(flat);
    }).catch(() => undefined);
  }, []);

  // ── Load product for editing ──────────────────────────────────────────────
  useEffect(() => {
    if (!id) return;
    setLoading(true);
    productsApi.getById(id).then((p) => {
      setProduct(p);
      setTitle(p.title);
      setSlug(p.slug);
      setDescription(p.description ?? '');
      setPrice(p.price);
      setComparePrice(p.compare_price ?? '');
      setSku(p.sku ?? '');
      setBarcode(p.barcode ?? '');
      setStock(String(p.stock));
      setWeight(p.weight ?? '');
      setIsActive(p.is_active);
      setIsFeatured(p.is_featured);
      setCategoryId(p.category_id ?? '');
      setTagsText(p.tags.join(', '));
      setVariants(
        p.variants.map((v) => ({
          _key: v.id,
          id: v.id,
          title: v.title,
          sku: v.sku ?? undefined,
          price: parseFloat(v.price),
          stock: v.stock,
          weight: v.weight ? parseFloat(v.weight) : undefined,
          optionsText: v.options ? JSON.stringify(v.options) : '',
        })),
      );
      setImages(p.images);
    }).catch((err) => {
      setError(getApiErrorMessage(err));
    }).finally(() => {
      setLoading(false);
    });
  }, [id]);

  // ── Slug auto-derive ──────────────────────────────────────────────────────
  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugTouched) setSlug(slugify(val));
  };

  // ── Variants helpers ──────────────────────────────────────────────────────
  const addVariant = () => setVariants((v) => [...v, newVariantDraft()]);
  const removeVariant = (i: number) => setVariants((v) => v.filter((_, idx) => idx !== i));
  const updateVariant = (i: number, patch: Partial<VariantDraft>) =>
    setVariants((v) => v.map((d, idx) => (idx === i ? { ...d, ...patch } : d)));

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const variantPayloads = variants.map(variantToPayload);

    try {
      if (isEditing && product) {
        await productsApi.update(product.id, {
          title: title || undefined,
          slug: slug || undefined,
          description: description || undefined,
          price: price ? parseFloat(price) : undefined,
          comparePrice: comparePrice ? parseFloat(comparePrice) : null,
          sku: sku || undefined,
          barcode: barcode || undefined,
          stock: parseInt(stock, 10),
          weight: weight ? parseFloat(weight) : undefined,
          isActive,
          isFeatured,
          categoryId: categoryId || null,
          tags,
          variants: variantPayloads,
        });
        navigate('/products');
      } else {
        const created = await productsApi.create({
          title,
          slug: slug || undefined,
          description: description || undefined,
          price: parseFloat(price) || 0,
          comparePrice: comparePrice ? parseFloat(comparePrice) : undefined,
          sku: sku || undefined,
          barcode: barcode || undefined,
          stock: parseInt(stock, 10) || 0,
          weight: weight ? parseFloat(weight) : undefined,
          isActive,
          isFeatured,
          categoryId: categoryId || undefined,
          tags,
          variants: variantPayloads as CreateVariantPayload[],
        });
        // After creation, go to edit page so user can upload images
        navigate(`/products/${created.id}/edit`, { replace: true });
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-400 text-sm">Loading…</div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button
          type="button"
          onClick={() => navigate('/products')}
          className="text-gray-400 hover:text-gray-700 transition-colors"
          title="Back to products"
        >
          ←
        </button>
        <h1 className="text-2xl font-bold text-gray-900">
          {isEditing ? 'Edit product' : 'New product'}
        </h1>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-8">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
            {error}
          </div>
        )}

        {/* ── Basic info ──────────────────────────────────────────────────── */}
        <section className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <h2 className="text-base font-semibold text-gray-900">Product info</h2>

          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              required
              placeholder="e.g. Classic Cotton T-Shirt"
              className="input w-full"
            />
          </div>

          {/* Slug */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Slug</label>
            <input
              type="text"
              value={slug}
              onChange={(e) => { setSlug(e.target.value); setSlugTouched(true); }}
              placeholder="auto-generated-from-title"
              className="input w-full font-mono text-sm"
            />
            <p className="text-xs text-gray-400 mt-1">
              Leave empty to auto-generate. Must be unique.
            </p>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <RichTextEditor
              value={description}
              onChange={setDescription}
              placeholder="Add a product description…"
            />
          </div>
        </section>

        {/* ── Pricing & inventory ─────────────────────────────────────────── */}
        <section className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <h2 className="text-base font-semibold text-gray-900">Pricing &amp; inventory</h2>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Price <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                  placeholder="0.00"
                  className="input w-full pl-7"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Compare-at price
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={comparePrice}
                  onChange={(e) => setComparePrice(e.target.value)}
                  placeholder="0.00"
                  className="input w-full pl-7"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Stock <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                required
                className="input w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">SKU</label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="TSHIRT-L-RED"
                className="input w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Barcode</label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="UPC / EAN"
                className="input w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Weight (kg)
              </label>
              <input
                type="number"
                min="0"
                step="0.001"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="0.5"
                className="input w-full"
              />
            </div>
          </div>
        </section>

        {/* ── Organisation ────────────────────────────────────────────────── */}
        <section className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <h2 className="text-base font-semibold text-gray-900">Organisation</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="input w-full"
              >
                <option value="">— None —</option>
                {categoryOptions.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tags{' '}
                <span className="text-xs text-gray-400 font-normal">(comma-separated)</span>
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="summer, sale, new-arrival"
                className="input w-full"
              />
            </div>
          </div>

          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 rounded text-primary-600"
              />
              <span className="text-sm text-gray-700">Active (visible in storefront)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="w-4 h-4 rounded text-primary-600"
              />
              <span className="text-sm text-gray-700">Featured</span>
            </label>
          </div>
        </section>

        {/* ── Variants ────────────────────────────────────────────────────── */}
        <section className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">Variants</h2>
            <button
              type="button"
              onClick={addVariant}
              className="btn btn-ghost text-sm"
            >
              + Add variant
            </button>
          </div>

          {variants.length === 0 ? (
            <p className="text-sm text-gray-400">
              No variants. The base price and stock above will be used.
            </p>
          ) : (
            <div className="space-y-2">
              {variants.map((v, i) => (
                <VariantRow
                  key={v._key}
                  draft={v}
                  index={i}
                  onChange={updateVariant}
                  onRemove={removeVariant}
                />
              ))}
            </div>
          )}
        </section>

        {/* ── Images ──────────────────────────────────────────────────────── */}
        <section className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <h2 className="text-base font-semibold text-gray-900">Images</h2>
          <ImageSection
            productId={product?.id ?? null}
            images={images}
            onImagesChange={setImages}
          />
        </section>

        {/* ── Save ────────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between pb-6">
          <button
            type="button"
            onClick={() => navigate('/products')}
            className="btn btn-ghost"
          >
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create product'}
          </button>
        </div>
      </form>
    </div>
  );
}
