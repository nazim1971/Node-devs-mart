export interface Product {
    id: string;
    title: string;
    slug: string;
    description: string;
    price: number;
    comparePrice: number | null;
    sku: string;
    barcode: string | null;
    stock: number;
    weight: number | null;
    isActive: boolean;
    isFeatured: boolean;
    categoryId: string;
    tags: string[];
    createdAt: Date;
    updatedAt: Date;
}
export interface ProductVariant {
    id: string;
    productId: string;
    title: string;
    price: number | null;
    stock: number;
    sku: string;
    /** e.g. { size: "M", color: "Red" } */
    options: Record<string, string>;
}
export interface ProductImage {
    id: string;
    productId: string;
    url: string;
    altText: string | null;
    sortOrder: number;
}
export interface Category {
    id: string;
    name: string;
    slug: string;
    parentId: string | null;
    imageUrl: string | null;
    isActive: boolean;
    sortOrder: number;
    children?: Category[];
}
//# sourceMappingURL=product.d.ts.map