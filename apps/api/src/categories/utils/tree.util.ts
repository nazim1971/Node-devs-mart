export interface FlatCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  parent_id: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

export interface CategoryNode extends FlatCategory {
  children: CategoryNode[];
}

/**
 * Converts a flat category list (from DB) into a nested tree.
 * Orphaned nodes (referencing a parent_id not in the list) are
 * promoted to the root level to avoid data loss.
 * Each level is sorted by sort_order ascending, then name.
 */
export function buildTree(flat: FlatCategory[]): CategoryNode[] {
  const map = new Map<string, CategoryNode>();

  for (const cat of flat) {
    map.set(cat.id, { ...cat, children: [] });
  }

  const roots: CategoryNode[] = [];

  for (const node of map.values()) {
    if (node.parent_id && map.has(node.parent_id)) {
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      map.get(node.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  sortLevel(roots);
  return roots;
}

function sortLevel(nodes: CategoryNode[]): void {
  nodes.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  for (const node of nodes) {
    if (node.children.length) sortLevel(node.children);
  }
}
