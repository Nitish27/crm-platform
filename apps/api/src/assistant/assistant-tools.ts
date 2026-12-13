import {
  MAX_ASSISTANT_REPORT_ROWS,
  type AssistantEvidence,
} from '@crm/contracts';
import type { DirectoryRepository } from '../directory/directory.repository.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { TenantContext } from '../organizations/organizations.repository.js';
import { computeReport } from '../reporting/report-data.js';
import type { AssistantToolCall } from './assistant-tool-plan.js';

export async function runAssistantTool(
  directory: DirectoryRepository,
  db: Prisma.TransactionClient,
  context: TenantContext,
  call: AssistantToolCall,
  now: Date,
): Promise<AssistantEvidence> {
  switch (call.tool) {
    case 'find_records': {
      const { records, hasMore } = await directory.searchByFilters(
        db,
        context,
        [call.filter.kind],
        {
          ...call.filter,
          sort: 'name',
          leadStatus: null,
          dealStatus: null,
          closeFrom: null,
          closeThrough: null,
        },
      );
      return { ...call, records, hasMore };
    }
    case 'run_report': {
      const report = await computeReport(db, context, call.filter, now);
      return {
        tool: call.tool,
        report: {
          ...report,
          rows: report.rows.slice(0, MAX_ASSISTANT_REPORT_ROWS),
          truncated:
            report.truncated || report.rows.length > MAX_ASSISTANT_REPORT_ROWS,
        },
      };
    }
  }
}
