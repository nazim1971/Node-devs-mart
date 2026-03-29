import type { JwtPayload } from '@mart/types';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

/**
 * JWT access-token strategy (name: "jwt-access").
 *
 * Extracts the Bearer token from the Authorization header, verifies its
 * signature with JWT_ACCESS_SECRET, and returns the decoded payload.
 * NestJS attaches the returned value to `request.user`.
 */
@Injectable()
export class JwtAccessStrategy extends PassportStrategy(Strategy, 'jwt-access') {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  /**
   * Called after signature verification succeeds.
   * Return value becomes `request.user` in controllers.
   */
  validate(payload: JwtPayload): JwtPayload {
    return payload;
  }
}
