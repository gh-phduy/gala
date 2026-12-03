import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BadRequestException } from '../shims/nest-common';

type Ctor<T> = new () => T;

/**
 * Như ValidationPipe toàn cục của acta-main-server: transform, whitelist,
 * chuyển kiểu ngầm, và gộp câu báo lỗi bằng "; ".
 */
export async function validateDto<T extends object>(
  dtoClass: Ctor<T>,
  plain: unknown,
): Promise<T> {
  const instance = plainToInstance(dtoClass, plain ?? {}, {
    enableImplicitConversion: true,
  });
  const errors = await validate(instance, {
    whitelist: true,
    validationError: { target: false, value: false },
  });
  if (errors.length > 0) {
    const collect = (errs: typeof errors): string[] =>
      errs.flatMap((e) => [
        ...Object.values(e.constraints ?? {}),
        ...(e.children?.length ? collect(e.children) : []),
      ]);
    const messages = collect(errors);
    throw new BadRequestException(
      messages.length ? messages.join('; ') : 'Dữ liệu không hợp lệ',
    );
  }
  return instance;
}
