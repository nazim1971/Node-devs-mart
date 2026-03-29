/** BullMQ queue name for all post-payment background jobs */
export const POST_PAYMENT_QUEUE = 'post-payment' as const;

/** Job names within the post-payment queue */
export const PostPaymentJobName = {
  CONFIRMATION_EMAIL: 'confirmation-email',
  INVENTORY_UPDATE: 'inventory-update',
  ANALYTICS_EVENT: 'analytics-event',
} as const;

export type PostPaymentJobName = (typeof PostPaymentJobName)[keyof typeof PostPaymentJobName];
