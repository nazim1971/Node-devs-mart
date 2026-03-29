import { SetMetadata } from '@nestjs/common';

/** Routes decorated with @Public() skip the global JwtAuthGuard. */
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = (): ReturnType<typeof SetMetadata> => SetMetadata(IS_PUBLIC_KEY, true);
