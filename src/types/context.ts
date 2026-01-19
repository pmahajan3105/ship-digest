export type ContextEntryType =
  | 'glossary'
  | 'module'
  | 'never_say'
  | 'talk_track'
  | 'synonym'
  | 'tone_internal'
  | 'tone_customer';

export interface ContextEntry {
  id: number;
  entryType: ContextEntryType;
  entryKey: string;
  entryValue: string;
  source: string;
  approvedBy?: string;
  updatedAt: Date;
}
