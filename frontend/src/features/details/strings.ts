/** The History panel's words (M7, D67): English, in one place, for M5d part 8 to move. */
export const en = {
  loading: 'Loading the history…',
  loadFailed: 'Could not load the history: ',
  fixes: 'Direct fixes',
  noFixes: 'No direct fixes yet.',
  plans: 'Recorded plans',
  noPlans: 'No recorded plan has changed it.',
  port: 'Port ',
  portFixes: (n: number) => `${n} port fixes`,
  recorded: 'Recorded',
  beforeAccounts: 'Before accounts',
  recordedBy: 'Recorded by ',
  requestedBy: ', requested by ',
  typed: ' (typed, before accounts)',
  foot: 'Who and when for every entry. Entries from before accounts keep what was typed then.',
} as const
