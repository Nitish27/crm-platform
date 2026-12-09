import { create } from 'zustand';

/** Transient continuation only. Invitation credentials never enter browser storage. */
export const useInvitationFlow = create<{ token: string }>(() => ({
  token: '',
}));
export const clearInvitationFlow = () =>
  useInvitationFlow.setState({ token: '' });
