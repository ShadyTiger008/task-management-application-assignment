// 1. PipeTransform tells NestJS this class is a custom 'Pipe' (data filter). BadRequestException is used when the user sends bad/invalid input.
import {
  PipeTransform,
  ArgumentMetadata,
  BadRequestException,
} from '@nestjs/common';
// 2. ZodSchema represents the rules/shapes of data we want to enforce (e.g. 'title must be a string').
import { ZodSchema } from 'zod';

// 3. ZodValidationPipe implements PipeTransform, making it a valid NestJS data validator.
export class ZodValidationPipe implements PipeTransform {
  // 4. In the constructor, we specify the Zod validation rules (schema) we want to use.
  constructor(private schema: ZodSchema) {}

  // 5. The transform method is called automatically by NestJS when input data arrives.
  transform(value: unknown, metadata: ArgumentMetadata) {
    // 6. We only want to validate request bodies (POST/PUT data). If it's a query parameter or path parameter, we let it pass through without validating.
    if (metadata.type !== 'body') {
      return value;
    }
    try {
      // 7. We run the Zod schema's parser. If the data matches the rules, parse returns the clean data.
      return this.schema.parse(value);
    } catch (error: any) {
      // 8. If the data is bad (like missing a title), Zod throws an error. We catch it and throw a 400 Bad Request exception back to the client, listing exactly what went wrong.
      throw new BadRequestException({
        message: 'Validation failed',
        errors: error.errors || error.message,
      });
    }
  }
}
