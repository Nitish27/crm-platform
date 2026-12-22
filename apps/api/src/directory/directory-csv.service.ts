import { Inject, Injectable } from '@nestjs/common';
import {
  companyInputSchema,
  contactInputSchema,
  CSV_HEADERS,
  dealInputSchema,
  leadInputSchema,
  MAX_CSV_EXPORT_ROWS,
  type CompanyInput,
  type ContactInput,
  type CrmErrorCode,
  type DealInput,
  type DirectoryImport,
  type DirectoryImportResult,
  type DirectoryKind,
  type DirectoryQuery,
  type LeadInput,
} from '@crm/contracts';
import {
  AuthorizationService,
  scopedOrganization,
} from '../authorization/authorization.service.js';
import {
  CollaborationTransactions,
  type CollaborationScope,
} from '../authorization/collaboration-transactions.js';
import { SafeProblem } from '../common/safe-problem.js';
import { auditRecord } from '../crm/crm-records.js';
import { enqueueWorkflows } from '../workflows/workflow-events.js';
import { normalizeLeadSource } from '../crm/lead-sources.js';
import { leadActor, recordLeadCreated } from '../crm/lead-transitions.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { formatCsv, parseCsv } from './csv-format.js';
import { requireDirectoryKind } from './directory-policy.js';
import { DIRECTORY_RESOURCES } from './directory-records.js';
import { DirectoryRepository } from './directory.repository.js';

type ImportRow =
  | { kind: 'company'; fields: CompanyInput }
  | { kind: 'contact'; fields: ContactInput }
  | { kind: 'lead'; fields: LeadInput }
  | { kind: 'deal'; fields: DealInput };

function validateRow(
  kind: DirectoryKind,
  raw: Record<string, string>,
): ImportRow | null {
  const input = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value.trim() !== ''),
  );
  switch (kind) {
    case 'company': {
      const result = companyInputSchema.safeParse(input);
      return result.success ? { kind, fields: result.data } : null;
    }
    case 'contact': {
      const result = contactInputSchema.safeParse(input);
      return result.success ? { kind, fields: result.data } : null;
    }
    case 'lead': {
      const result = leadInputSchema.safeParse(input);
      return result.success ? { kind, fields: result.data } : null;
    }
    case 'deal': {
      const result = dealInputSchema.safeParse(input);
      return result.success ? { kind, fields: result.data } : null;
    }
  }
}
async function missingRelationship(
  db: Prisma.TransactionClient,
  context: TenantContext,
  row: ImportRow,
) {
  const { organizationId } = context;
  if (
    (row.kind === 'contact' || row.kind === 'deal') &&
    row.fields.companyId &&
    !(await db.company.findFirst({
      where: {
        organizationId,
        id: row.fields.companyId,
        organization: scopedOrganization(context, 'companies.read'),
      },
      select: { id: true },
    }))
  )
    return 'Company is unavailable.';
  if (row.kind === 'deal') {
    if (
      row.fields.contactId &&
      !(await db.contact.findFirst({
        where: {
          organizationId,
          id: row.fields.contactId,
          organization: scopedOrganization(context, 'contacts.read'),
        },
        select: { id: true },
      }))
    )
      return 'Contact is unavailable.';
    if (
      !(await db.salesStage.findUnique({
        where: {
          organizationId_pipelineId_id: {
            organizationId,
            pipelineId: row.fields.pipelineId,
            id: row.fields.stageId,
          },
        },
        select: { id: true },
      }))
    )
      return 'Pipeline stage is unavailable.';
  }
  return null;
}
function createRow(
  db: Prisma.TransactionClient,
  context: TenantContext,
  row: ImportRow,
) {
  const scope = {
    organizationId: context.organizationId,
    ownerMembershipId: context.membershipId,
  };
  switch (row.kind) {
    case 'company':
      return db.company.create({
        data: { ...row.fields, ...scope },
        select: { id: true },
      });
    case 'contact':
      return db.contact.create({
        data: { ...row.fields, ...scope },
        select: { id: true },
      });
    case 'lead':
      return db.lead.create({
        data: { ...row.fields, ...scope },
        select: { id: true },
      });
    case 'deal':
      return db.deal.create({
        data: {
          ...row.fields,
          ...scope,
          expectedCloseDate: row.fields.expectedCloseDate
            ? new Date(row.fields.expectedCloseDate + 'T00:00:00.000Z')
            : null,
        },
        select: { id: true },
      });
  }
}

@Injectable()
export class DirectoryCsvService {
  constructor(
    @Inject(AuthorizationService)
    private readonly authorization: AuthorizationService,
    @Inject(CollaborationTransactions)
    private readonly transactions: CollaborationTransactions,
    @Inject(DirectoryRepository)
    private readonly repository: DirectoryRepository,
  ) {}

  import(scope: CollaborationScope, input: DirectoryImport) {
    return this.transactions.run(
      scope,
      'directory.import',
      async (db): Promise<DirectoryImportResult> => {
        await requireDirectoryKind(
          this.authorization,
          scope.tenant,
          input.kind,
          db,
        );
        await this.authorization.require(
          scope.tenant,
          `${DIRECTORY_RESOURCES[input.kind]}.create`,
          db,
        );
        let parsed: string[][];
        try {
          parsed = parseCsv(input.kind, input.csv);
        } catch (error) {
          return {
            rows: 0,
            imported: 0,
            errors: [
              {
                row: 1,
                message:
                  error instanceof Error
                    ? error.message
                    : 'Check the CSV file.',
              },
            ],
          };
        }
        const [headers = [], ...rows] = parsed;
        const validated: ImportRow[] = [];
        const errors: DirectoryImportResult['errors'] = [];
        for (const [index, cells] of rows.entries()) {
          const row = validateRow(
            input.kind,
            Object.fromEntries(
              headers.map((header, column) => [header, cells[column] ?? '']),
            ),
          );
          if (!row || cells.length !== headers.length) {
            errors.push({
              row: index + 2,
              message:
                'Check required fields, field formats, and the number of columns.',
            });
            continue;
          }
          const unavailable = await missingRelationship(db, scope.tenant, row);
          if (unavailable)
            errors.push({ row: index + 2, message: unavailable });
          else validated.push(row);
        }
        if (input.preview || errors.length)
          return { rows: rows.length, imported: 0, errors };
        const actor = input.kind === 'lead' ? await leadActor(db, scope) : null;
        for (const row of validated) {
          if (row.kind === 'lead')
            row.fields.source = await normalizeLeadSource(
              db,
              scope.tenant.organizationId,
              row.fields.source,
            );
          const created = await createRow(db, scope.tenant, row);
          await auditRecord(db, scope, `${row.kind}.created`, created.id);
          if (row.kind === 'lead') {
            await recordLeadCreated(
              db,
              scope.tenant.organizationId,
              { id: created.id, status: row.fields.status },
              actor,
            );
            await enqueueWorkflows(
              db,
              scope.tenant.organizationId,
              { ...created, revision: 0 },
              { kind: 'LEAD_CREATED', status: row.fields.status },
            );
          }
        }
        await auditRecord(
          db,
          scope,
          'directory.imported',
          scope.tenant.organizationId,
        );
        return { rows: rows.length, imported: validated.length, errors };
      },
    );
  }

  async export(context: TenantContext, query: DirectoryQuery) {
    const { rows, companies, contacts } = await this.repository.exportRows(
      context,
      query,
    );
    if (rows.length > MAX_CSV_EXPORT_ROWS)
      throw new SafeProblem<CrmErrorCode>(
        'DIRECTORY_EXPORT_LIMIT',
        409,
        'Narrow the filters to export up to 500 records.',
      );
    const headers: readonly string[] = CSV_HEADERS[query.kind];
    return formatCsv([
      [...headers],
      ...rows.map((row) =>
        headers.map((header) => {
          const value = row[header as keyof typeof row];
          if (header === 'companyId')
            return typeof value === 'string' && companies.has(value)
              ? value
              : '';
          if (header === 'contactId')
            return typeof value === 'string' && contacts.has(value)
              ? value
              : '';
          if (value instanceof Date) return value.toISOString().slice(0, 10);
          return value == null ? '' : String(value);
        }),
      ),
    ]);
  }
}
