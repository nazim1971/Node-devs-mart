import { IsObject } from 'class-validator';

export class UpdateFeatureFlagsDto {
  /**
   * Key-value map of feature flags to set/override.
   * Values can be booleans, strings, or numbers.
   * Existing flags NOT present in this map are preserved (deep-merge).
   *
   * @example { "advancedSeo": true, "maxProducts": 500 }
   */
  @IsObject()
  flags: Record<string, boolean | string | number>;
}
