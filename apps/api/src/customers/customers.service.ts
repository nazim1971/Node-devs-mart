import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

import { PrismaService } from '../prisma/prisma.service';
import { requireTenantStore } from '../tenant/tenant.context';

import type { CustomerPayload, CustomerProfile, CustomerRow } from './customer.types';
import type { LoginCustomerDto } from './dto/login-customer.dto';
import type { RegisterCustomerDto } from './dto/register-customer.dto';

const BCRYPT_ROUNDS = 12;
/** Customer tokens are long-lived since there is no refresh flow yet */
const CUSTOMER_JWT_EXPIRES = '30d';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  // ── Registration ─────────────────────────────────────────────────────────────

  async register(dto: RegisterCustomerDto): Promise<{ customer: CustomerProfile; token: string }> {
    const { tenant, schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();
    const email = dto.email.toLowerCase();

    // Check for duplicate email
    const existing = await db.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT id FROM "${schemaName}".customers WHERE email = $1 LIMIT 1`,
      email,
    );
    if (existing.length > 0) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const rows = await db.$queryRawUnsafe<CustomerProfile[]>(
      `INSERT INTO "${schemaName}".customers
         (email, password_hash, first_name, last_name, phone, is_guest)
       VALUES ($1, $2, $3, $4, $5, false)
       RETURNING
         id,
         email,
         first_name  AS "firstName",
         last_name   AS "lastName",
         phone,
         is_active   AS "isActive",
         created_at  AS "createdAt"`,
      email,
      passwordHash,
      dto.firstName,
      dto.lastName,
      dto.phone ?? null,
    );

    const customer = rows[0]!;
    const token = this.signToken(customer.id, customer.email, tenant.id);

    return { customer, token };
  }

  // ── Login ─────────────────────────────────────────────────────────────────────

  async login(dto: LoginCustomerDto): Promise<{ customer: CustomerProfile; token: string }> {
    const { tenant, schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();
    const email = dto.email.toLowerCase();

    const rows = await db.$queryRawUnsafe<CustomerRow[]>(
      `SELECT
         id,
         email,
         first_name  AS "firstName",
         last_name   AS "lastName",
         phone,
         is_active   AS "isActive",
         created_at  AS "createdAt",
         password_hash AS "passwordHash"
       FROM "${schemaName}".customers
       WHERE email = $1 AND is_guest = false
       LIMIT 1`,
      email,
    );

    if (rows.length === 0) {
      // Constant-time response to avoid leaking account existence
      await bcrypt.hash('dummy-password-for-timing', 1);
      throw new UnauthorizedException('Invalid email or password');
    }

    const row = rows[0]!;

    if (!row.isActive) {
      throw new UnauthorizedException('Account is disabled. Please contact support.');
    }

    const passwordMatch = await bcrypt.compare(dto.password, row.passwordHash);
    if (!passwordMatch) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // Update last login timestamp (fire-and-forget)
    void db.$executeRawUnsafe(
      `UPDATE "${schemaName}".customers SET last_login_at = NOW() WHERE id = $1::uuid`,
      row.id,
    );

    const customer: CustomerProfile = {
      id: row.id,
      email: row.email,
      firstName: row.firstName,
      lastName: row.lastName,
      phone: row.phone,
      isActive: row.isActive,
      createdAt: row.createdAt,
    };
    const token = this.signToken(customer.id, customer.email, tenant.id);

    return { customer, token };
  }

  // ── Profile ───────────────────────────────────────────────────────────────────

  async findById(customerId: string): Promise<CustomerProfile> {
    const { schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();

    const rows = await db.$queryRawUnsafe<CustomerProfile[]>(
      `SELECT
         id,
         email,
         first_name  AS "firstName",
         last_name   AS "lastName",
         phone,
         is_active   AS "isActive",
         created_at  AS "createdAt"
       FROM "${schemaName}".customers
       WHERE id = $1::uuid AND is_guest = false
       LIMIT 1`,
      customerId,
    );

    if (rows.length === 0) {
      throw new NotFoundException('Customer not found');
    }
    return rows[0]!;
  }

  // ── Guest customer creation (used by guest checkout) ──────────────────────────

  /**
   * Find or create a guest customer record (no password) for the given email.
   * Used during guest checkout so orders have a customer_id FK.
   */
  async findOrCreateGuest(
    email: string,
    firstName: string,
    lastName: string,
    schemaName: string,
  ): Promise<string> {
    const db = this.prisma.forTenant();
    const normalEmail = email.toLowerCase();

    // Prefer an existing guest (or registered) customer with this email
    const existing = await db.$queryRawUnsafe<Array<{ id: string }>>(
      `SELECT id FROM "${schemaName}".customers WHERE email = $1 LIMIT 1`,
      normalEmail,
    );
    if (existing.length > 0) return existing[0]!.id;

    const rows = await db.$queryRawUnsafe<Array<{ id: string }>>(
      `INSERT INTO "${schemaName}".customers
         (email, first_name, last_name, is_guest)
       VALUES ($1, $2, $3, true)
       RETURNING id`,
      normalEmail,
      firstName,
      lastName,
    );
    return rows[0]!.id;
  }

  // ── JWT helpers ───────────────────────────────────────────────────────────────

  private signToken(customerId: string, email: string, tenantId: string): string {
    const payload: CustomerPayload = {
      sub: customerId,
      email,
      tenantId,
      type: 'customer',
    };
    return this.jwt.sign(payload, {
      secret: this.config.getOrThrow<string>('JWT_CUSTOMER_SECRET'),
      expiresIn: CUSTOMER_JWT_EXPIRES,
    });
  }

  /**
   * Verifies a customer JWT.  Throws UnauthorizedException on failure.
   * Called by CustomerJwtGuard and CustomerOptionalJwtGuard.
   */
  verifyToken(token: string): CustomerPayload {
    try {
      const payload = this.jwt.verify<CustomerPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_CUSTOMER_SECRET'),
      });
      if (payload.type !== 'customer') {
        throw new UnauthorizedException('Invalid token type');
      }
      return payload;
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Invalid or expired session. Please log in again.');
    }
  }
}
