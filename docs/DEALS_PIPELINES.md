# Deals and pipelines

Deal details show the recorded UTC close date for won and lost deals. Deal creation in a closed stage and changes of outcome record the current close date. Reopening clears it. [Sales dashboard](SALES_INTELLIGENCE.md)

Open **Deals** to see the board for a workspace. Start with the Sales pipeline or select another pipeline. Add a deal with a name and stage. You can enter a value, select a currency, set an expected close date, and link a workspace contact or company. New deals start assigned to their creator.

## Work on the board

- Drag a card into another column or select its **Move** action to choose a destination stage. The move dialog supports destinations in a different pipeline.
- Search deal names or filter by ownership. Counts and paging apply within each stage.
- Follow a card to edit its details, view its related records, or change its owner. Won and Lost columns set the outcome. Open-stage probabilities come from pipeline configuration.
- Scroll horizontally inside the board on narrow screens. The move dialog works with a keyboard or touch.

## Configure pipelines

The starter Sales pipeline has New opportunity, Qualified, Proposal, Won, and Lost stages. Open **Pipelines** to add a pipeline or change its name, stage names, order, outcomes, and probabilities. A workspace supports up to 20 pipelines. Each pipeline has 3–12 stages and at least one Open, Won, and Lost stage. Won uses 100% and Lost uses 0%.

Rename and reorder stages in place. Move deals out of a stage before removing it or changing its outcome. Empty a pipeline before deleting it. Saving a pipeline applies the whole configuration in one transaction.

| Action                                 | Owner | Admin | Manager | Member | Viewer |
| -------------------------------------- | ----- | ----- | ------- | ------ | ------ |
| View deals and pipelines               | Yes   | Yes   | Yes     | Yes    | Yes    |
| Create, edit and move deals            | Yes   | Yes   | Yes     | Yes    | —      |
| Configure pipelines and reassign deals | Yes   | Yes   | Yes     | —      | —      |
| Delete deals                           | Yes   | Yes   | —       | —      | —      |

Membership and current permissions govern access. Related contact and company names require their own read grants. Assigning a new owner requires `crm.assign` and `deals.update`. Removing a member clears the assignment and updates the deal revision. Deleting a linked contact or company clears that link and updates the deal revision.

## API

Paths start with `/api/v1/organizations/{organizationId}`. Writes require a verified session, the configured Origin and session CSRF proof.

| Method | Path                | Input                                                                                               |
| ------ | ------------------- | --------------------------------------------------------------------------------------------------- |
| GET    | `/pipelines`        | Returns ordered stages and pipeline revisions.                                                      |
| POST   | `/pipelines`        | Pipeline name and stages in order. Each stage has a name, kind and probability.                     |
| PATCH  | `/pipelines/{id}`   | Name, revision, and complete ordered stage list. Include IDs for stages to keep.                    |
| DELETE | `/pipelines/{id}`   | Current revision.                                                                                   |
| GET    | `/deals`            | Optional pipelineId, stageId, q, owner, cursor, and limit. A stage filter requires a pipeline.      |
| POST   | `/deals`            | Name, pipelineId and stageId. Optional value, currency, expectedCloseDate, contactId and companyId. |
| GET    | `/deals/{id}`       | Returns the deal, stage and permitted relationships.                                                |
| PATCH  | `/deals/{id}`       | Current revision and changed fields. Set a relationship to null to clear it.                        |
| PATCH  | `/deals/{id}/move`  | Current revision, destination pipelineId and stageId.                                               |
| PATCH  | `/deals/{id}/owner` | Current revision and ownerMembershipId or null.                                                     |
| DELETE | `/deals/{id}`       | Current revision.                                                                                   |

Amounts use the JSON field `amount`, stored as exact decimals. Send a nonnegative decimal string with up to two fractional digits or null. Supported currencies are USD, INR, EUR, GBP, CAD, AUD, NZD, CHF, SGD, and AED. Expected close dates use `YYYY-MM-DD`. Owners filter as `mine` or `unassigned`. Stale writes return `CRM_RECORD_CONFLICT`. Reopen the form to load the latest revision.

Apply the additive migration with `pnpm db:migrate`. The migration creates a starter pipeline for existing workspaces. New workspaces receive the same stages during creation.
