import {
  Inject,
  Injectable,
  NotFoundException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { z } from 'zod';
import { accountContext, type AccountRequest } from '../auth/session.guard.js';
import { OrganizationError } from './organization-error.js';
import { requireOpenWorkspace } from './workspace-state.js';
import {
  OrganizationsRepository,
  type TenantContext,
} from './organizations.repository.js';

export type TenantRequest = AccountRequest & { tenant?: TenantContext };
export function tenantContext(request: TenantRequest): TenantContext {
  if (!request.tenant) throw new NotFoundException();
  return request.tenant;
}
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    @Inject(OrganizationsRepository)
    private readonly repository: OrganizationsRepository,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<TenantRequest>();
    const account = accountContext(request);
    const organizationId =
      request.params.organizationId ?? account.activeOrganizationId;
    if (!organizationId) throw new OrganizationError('WORKSPACE_REQUIRED');
    if (!z.uuid().safeParse(organizationId).success)
      throw new NotFoundException();
    const membership = await this.repository.membership(
      account.userId,
      organizationId as string,
    );
    if (!membership) throw new NotFoundException();
    requireOpenWorkspace(membership.organization.suspendedAt);
    request.tenant = Object.freeze({
      userId: account.userId,
      organizationId: membership.organizationId,
      membershipId: membership.id,
    });
    return true;
  }
}
