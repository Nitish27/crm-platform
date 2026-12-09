import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { AuthorizationService } from './authorization.service.js';
import { PermissionGuard } from './permission.guard.js';

it('denies a protected handler with missing permission metadata before touching data', async () => {
  const guard = new PermissionGuard(new Reflector(), {
    require: () => {
      throw new Error('Data must not be accessed');
    },
  } as unknown as AuthorizationService);
  const context = {
    getHandler: () => function unconfigured() {},
    getClass: () => class UnconfiguredController {},
  } as unknown as ExecutionContext;
  await expect(guard.canActivate(context)).rejects.toMatchObject({
    code: 'FORBIDDEN',
  });
});
