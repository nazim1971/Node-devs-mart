/**
 * Shape of the decoded customer JWT payload.
 * The `type: 'customer'` discriminant separates it from staff tokens.
 */
export interface CustomerPayload {
  /** Customer UUID */
  sub: string;
  email: string;
  tenantId: string;
  /** Discriminant — ensures customer tokens can't be used on staff routes */
  type: 'customer';
  iat?: number;
  exp?: number;
}

/** Subset of the customers DB row returned to callers */
export interface CustomerProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  isActive: boolean;
  createdAt: Date;
}

/** Internal DB row including password hash (never returned to callers) */
export interface CustomerRow extends CustomerProfile {
  passwordHash: string;
}
