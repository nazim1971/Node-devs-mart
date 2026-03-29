import { useEffect, useRef, useState } from 'react';

import { getApiErrorMessage } from '../../lib/api';
import type { CategoryNode, CreateCategoryPayload, FlatCategory, UpdateCategoryPayload } from '../../lib/categories.api';
import { categoriesApi } from '../../lib/categories.api';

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

// ── Flatten tree for parent dropdown ─────────────────────────────────────────
function flattenTree(nodes: CategoryNode[], depth = 0): Array<FlatCategory & { depth: number }> {
  return nodes.flatMap((n) => [
    { ...n, depth },
    ...flattenTree(n.children, depth + 1),
  ]);
}

// ── Category form modal ───────────────────────────────────────────────────────
interface CategoryFormProps {
  allCategories: CategoryNode[];
  editing: FlatCategory | null;
  onClose: () => void;
  onSaved: () => void;
}

function CategoryForm({ allCategories, editing, onClose, onSaved }: CategoryFormProps) {
  const [name, setName] = useState(editing?.name ?? '');
  const [slug, setSlug] = useState(editing?.slug ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [parentId, setParentId] = useState<string>(editing?.parent_id ?? '');
  const [imageUrl, setImageUrl] = useState(editing?.image_url ?? '');
  const [isActive, setIsActive] = useState(editing?.is_active ?? true);
  const [sortOrder, setSortOrder] = useState(editing?.sort_order ?? 0);
  const [slugTouched, setSlugTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const flat = flattenTree(allCategories);
  // Exclude the category being edited and its own subtree from parent options
  const parentOptions = editing
    ? flat.filter((c) => {
        // Prevent selecting self or any descendant as parent
        const isDescendant = (node: CategoryNode): boolean =>
          node.id === editing.id || node.children.some(isDescendant);
        return !allCategories.some(isDescendant) && c.id !== editing.id;
      })
    : flat;

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugTouched) setSlug(slugify(val));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload: CreateCategoryPayload | UpdateCategoryPayload = {
        name: name.trim(),
        slug: slug.trim() || undefined,
        description: description.trim() || undefined,
        imageUrl: imageUrl.trim() || undefined,
        parentId: parentId || undefined,
        isActive,
        sortOrder,
      };

      if (editing) {
        await categoriesApi.update(editing.id, {
          ...payload,
          parentId: parentId || null,
        } as UpdateCategoryPayload);
      } else {
        await categoriesApi.create(payload as CreateCategoryPayload);
      }
      onSaved();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg bg-white rounded-xl shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            {editing ? 'Edit Category' : 'New Category'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
            aria-label="Close"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          {/* Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              required
              maxLength={255}
              placeholder="e.g. Men's Clothing"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>

          {/* Slug */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Slug</label>
            <input
              type="text"
              value={slug}
              onChange={(e) => { setSlug(e.target.value); setSlugTouched(true); }}
              maxLength={255}
              placeholder="auto-generated from name"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Optional description"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
            />
          </div>

          {/* Parent + Sort order row */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Parent</label>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-white"
              >
                <option value="">— Root (no parent) —</option>
                {parentOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {'  '.repeat(c.depth)}
                    {c.depth > 0 ? '└ ' : ''}
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Sort order</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                min={0}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              />
            </div>
          </div>

          {/* Image URL */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Image URL</label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>

          {/* Active toggle */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              onClick={() => setIsActive((v) => !v)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                isActive ? 'bg-primary-600' : 'bg-gray-200'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                  isActive ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
            <span className="text-sm text-gray-700">Active (visible on storefront)</span>
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
          )}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="flex-1 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? 'Saving…' : editing ? 'Save changes' : 'Create category'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Delete confirmation ────────────────────────────────────────────────────────
interface DeleteConfirmProps {
  category: FlatCategory;
  onCancel: () => void;
  onConfirmed: () => void;
}

function DeleteConfirm({ category, onCancel, onConfirmed }: DeleteConfirmProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await categoriesApi.remove(category.id);
      onConfirmed();
    } catch (err) {
      setError(getApiErrorMessage(err));
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm bg-white rounded-xl shadow-2xl p-6">
        <h3 className="text-base font-semibold text-gray-900 mb-2">Delete category?</h3>
        <p className="text-sm text-gray-600 mb-4">
          <span className="font-medium">{category.name}</span> will be deleted. Its sub-categories
          will be promoted to the root level.
        </p>
        {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 px-3 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="flex-1 px-3 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Tree node row ──────────────────────────────────────────────────────────────
interface TreeNodeProps {
  node: CategoryNode;
  siblings: CategoryNode[];
  siblingIndex: number;
  depth: number;
  onEdit: (cat: FlatCategory) => void;
  onDelete: (cat: FlatCategory) => void;
  onMoveUp: (id: string, siblings: CategoryNode[], index: number) => void;
  onMoveDown: (id: string, siblings: CategoryNode[], index: number) => void;
}

function TreeNode({
  node,
  siblings,
  siblingIndex,
  depth,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
}: TreeNodeProps) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children.length > 0;

  return (
    <>
      <tr className="hover:bg-gray-50 group">
        {/* Expand / indent */}
        <td className="px-4 py-3 w-full">
          <div className="flex items-center gap-2" style={{ paddingLeft: `${depth * 24}px` }}>
            {hasChildren ? (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="w-5 h-5 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0"
                aria-label={expanded ? 'Collapse' : 'Expand'}
              >
                <svg className={`w-4 h-4 transition-transform ${expanded ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            ) : (
              <span className="w-5 flex-shrink-0" />
            )}

            {node.image_url ? (
              <img
                src={node.image_url}
                alt={node.name}
                className="w-8 h-8 rounded object-cover flex-shrink-0 border border-gray-100"
              />
            ) : (
              <div className="w-8 h-8 rounded bg-gray-100 flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                </svg>
              </div>
            )}

            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{node.name}</p>
              <p className="text-xs text-gray-400 font-mono truncate">{node.slug}</p>
            </div>
          </div>
        </td>

        {/* Status */}
        <td className="px-4 py-3 text-sm whitespace-nowrap">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
              node.is_active
                ? 'bg-green-100 text-green-700'
                : 'bg-gray-100 text-gray-500'
            }`}
          >
            {node.is_active ? 'Active' : 'Hidden'}
          </span>
        </td>

        {/* Children count */}
        <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">
          {node.children.length > 0 ? `${node.children.length} sub` : '—'}
        </td>

        {/* Reorder */}
        <td className="px-4 py-3 whitespace-nowrap">
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              type="button"
              disabled={siblingIndex === 0}
              onClick={() => onMoveUp(node.id, siblings, siblingIndex)}
              className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              title="Move up"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
              </svg>
            </button>
            <button
              type="button"
              disabled={siblingIndex === siblings.length - 1}
              onClick={() => onMoveDown(node.id, siblings, siblingIndex)}
              className="p-1 text-gray-400 hover:text-gray-600 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              title="Move down"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
          </div>
        </td>

        {/* Actions */}
        <td className="px-4 py-3 text-right whitespace-nowrap">
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => onEdit(node)}
              className="text-xs font-medium text-primary-600 hover:text-primary-800 transition-colors"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDelete(node)}
              className="text-xs font-medium text-red-500 hover:text-red-700 transition-colors"
            >
              Delete
            </button>
          </div>
        </td>
      </tr>

      {/* Children */}
      {expanded &&
        hasChildren &&
        node.children.map((child, idx) => (
          <TreeNode
            key={child.id}
            node={child}
            siblings={node.children}
            siblingIndex={idx}
            depth={depth + 1}
            onEdit={onEdit}
            onDelete={onDelete}
            onMoveUp={onMoveUp}
            onMoveDown={onMoveDown}
          />
        ))}
    </>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export function CategoriesPage(): JSX.Element {
  const [tree, setTree] = useState<CategoryNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState<FlatCategory | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<FlatCategory | null>(null);
  const reorderTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await categoriesApi.getTree();
      setTree(data);
    } catch (err) {
      setLoadError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleEdit = (cat: FlatCategory) => {
    setEditingCategory(cat);
    setShowForm(true);
  };

  const handleDelete = (cat: FlatCategory) => {
    setDeletingCategory(cat);
  };

  const handleFormClose = () => {
    setShowForm(false);
    setEditingCategory(null);
  };

  const handleSaved = () => {
    handleFormClose();
    void load();
  };

  const handleDeleteConfirmed = () => {
    setDeletingCategory(null);
    void load();
  };

  /** Move a sibling within the same level up or down by swapping sort_order values */
  const swap = (
    siblings: CategoryNode[],
    indexA: number,
    indexB: number,
  ) => {
    const items = siblings.map((s, i) => ({
      id: s.id,
      sortOrder: i === indexA ? indexB : i === indexB ? indexA : i,
    }));

    // Optimistic update — re-sort tree locally
    setTree((prev) => reorderInTree(prev, items));

    // Debounce API call to avoid hammering on rapid clicks
    if (reorderTimeout.current) clearTimeout(reorderTimeout.current);
    reorderTimeout.current = setTimeout(() => {
      void categoriesApi.reorder(items).catch(() => void load());
    }, 400);
  };

  const handleMoveUp = (_id: string, siblings: CategoryNode[], index: number) => {
    if (index === 0) return;
    swap(siblings, index, index - 1);
  };

  const handleMoveDown = (_id: string, siblings: CategoryNode[], index: number) => {
    if (index === siblings.length - 1) return;
    swap(siblings, index, index + 1);
  };

  const count = flattenTree(tree).length;

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Categories</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {loading ? 'Loading…' : `${count} ${count === 1 ? 'category' : 'categories'}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => { setEditingCategory(null); setShowForm(true); }}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Category
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20 text-gray-400">
          <svg className="w-6 h-6 animate-spin mr-2" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
          </svg>
          Loading categories…
        </div>
      )}

      {/* Error */}
      {loadError && !loading && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700 flex items-center gap-2">
          <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
          {loadError}
        </div>
      )}

      {/* Empty state */}
      {!loading && !loadError && tree.length === 0 && (
        <div className="text-center py-20 bg-white rounded-xl border border-gray-200">
          <svg className="w-12 h-12 mx-auto text-gray-300 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
          </svg>
          <p className="text-gray-500 font-medium">No categories yet</p>
          <p className="text-sm text-gray-400 mt-1 mb-4">Create your first category to get started.</p>
          <button
            type="button"
            onClick={() => { setEditingCategory(null); setShowForm(true); }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            New Category
          </button>
        </div>
      )}

      {/* Tree table */}
      {!loading && !loadError && tree.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Sub-categories
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Order
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {tree.map((node, idx) => (
                <TreeNode
                  key={node.id}
                  node={node}
                  siblings={tree}
                  siblingIndex={idx}
                  depth={0}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  onMoveUp={handleMoveUp}
                  onMoveDown={handleMoveDown}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modals */}
      {showForm && (
        <CategoryForm
          allCategories={tree}
          editing={editingCategory}
          onClose={handleFormClose}
          onSaved={handleSaved}
        />
      )}

      {deletingCategory && (
        <DeleteConfirm
          category={deletingCategory}
          onCancel={() => setDeletingCategory(null)}
          onConfirmed={handleDeleteConfirmed}
        />
      )}
    </div>
  );
}

// ── Optimistic tree reorder utility ──────────────────────────────────────────
function reorderInTree(
  nodes: CategoryNode[],
  items: Array<{ id: string; sortOrder: number }>,
): CategoryNode[] {
  const orderMap = new Map(items.map((i) => [i.id, i.sortOrder]));

  const applyToLevel = (level: CategoryNode[]): CategoryNode[] => {
    const updated = level.map((n) => ({
      ...n,
      sort_order: orderMap.has(n.id) ? orderMap.get(n.id)! : n.sort_order,
      children: applyToLevel(n.children),
    }));
    return updated.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  };

  return applyToLevel(nodes);
}
