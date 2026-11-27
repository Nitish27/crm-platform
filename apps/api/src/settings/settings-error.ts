import { SafeProblem } from '../common/safe-problem.js';

export class SettingsError extends SafeProblem<'SETTINGS_CONFLICT'> {
  constructor() {
    super(
      'SETTINGS_CONFLICT',
      409,
      'These settings changed since you opened them. Load the current values, review your changes, and save again.',
    );
  }
}
