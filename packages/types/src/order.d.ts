import type { OrderStatus, PaymentProvider, PaymentStatus } from './enums';
export interface Order {
    id: string;
    customerId: string;
    status: OrderStatus;
    total: number;
    subtotal: number;
    discountAmount: number;
    shippingCost: number;
    currency: string;
    notes: string | null;
    createdAt: Date;
    updatedAt: Date;
}
export interface OrderItem {
    id: string;
    orderId: string;
    productId: string;
    variantId: string | null;
    title: string;
    quantity: number;
    unitPrice: number;
    total: number;
}
export interface ShippingAddress {
    firstName: string;
    lastName: string;
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    phone: string;
}
export interface Payment {
    id: string;
    orderId: string;
    provider: PaymentProvider;
    status: PaymentStatus;
    amount: number;
    currency: string;
    gatewayRef: string | null;
    gatewayResponse: Record<string, unknown> | null;
    createdAt: Date;
}
//# sourceMappingURL=order.d.ts.map