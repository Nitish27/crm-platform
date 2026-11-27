import {
  Inject,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PermissionKey } from '@crm/contracts';
import {
  tenantContext,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import { AuthorizationService } from './authorization.service.js';
import { CollaborationError } from './collaboration-error.js';

export const RequirePermission = (permission: PermissionKey) =>
  SetMetadata('requiredPermission', permission);
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.getAllAndOverride<PermissionKey>(
      'requiredPermission',
      [context.getHandler(), context.getClass()],
    );
    if (!permission) throw new CollaborationError('FORBIDDEN');
    await this.authorization.require(
      tenantContext(context.switchToHttp().getRequest<TenantRequest>()),
      permission,
    );
    return true;
  }
}
