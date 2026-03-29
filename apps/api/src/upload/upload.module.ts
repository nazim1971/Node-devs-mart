import { Global, Module } from '@nestjs/common';

import { ImageService } from './image.service';

/**
 * UploadModule — @Global so ImageService can be injected in any module
 * (StoreModule, CategoriesModule, ProductModule, etc.) without re-importing.
 */
@Global()
@Module({
  providers: [ImageService],
  exports: [ImageService],
})
export class UploadModule {}
