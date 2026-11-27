import type { WorkspaceSettingsInput } from '@crm/contracts';
// Owned by one page instance, above the tenant content's intentional remount.
// Nothing is persisted or shared between accounts/pages.
export class WorkspaceDraft {
  private key = '';
  private value: WorkspaceSettingsInput | undefined;
  read(key: string) {
    return this.key === key ? this.value : undefined;
  }
  save(key: string, value: WorkspaceSettingsInput) {
    this.key = key;
    this.value = value;
  }
  retain(key: string) {
    if (key !== this.key) {
      this.key = key;
      this.value = undefined;
    }
  }
}
