/**
 * Typed job data shapes for every job in the post-payment BullMQ queue.
 * Using a discriminated union keeps the processor type-safe.
 */

export interface OrderConfirmationEmailJobData {
  jobName: 'confirmation-email';
  schemaName: string;
  tenantId: string;
  orderId: string;
  orderNumber: number;
  customerEmail: string;
  customerName: string;
  orderTotal: number;
  currency: string;
  /** ISO timestamp for display */
  paidAt: string;
}

export interface InventoryUpdateJobData {
  jobName: 'inventory-update';
  schemaName: string;
  tenantId: string;
  orderId: string;
}

export interface AnalyticsEventJobData {
  jobName: 'analytics-event';
  schemaName: string;
  tenantId: string;
  orderId: string;
  amount: number;
  currency: string;
  gateway: string;
}

export type PostPaymentJobData =
  | OrderConfirmationEmailJobData
  | InventoryUpdateJobData
  | AnalyticsEventJobData;
