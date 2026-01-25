export type ShipItemStatus =
  | 'NEW'
  | 'NEEDS_PM'
  | 'READY'
  | 'INCLUDED_IN_WEEKLY'
  | 'DRAFTED'
  | 'APPROVED'
  | 'PUBLISHED';

export type ShipItemCategory = 'Feature' | 'Improvement' | 'Fix';

export interface EvidenceLink {
  type: 'pr' | 'linear' | 'doc' | 'other';
  label: string;
  url: string;
}

export interface ShipItem {
  id: string;
  createdAt: Date;
  mergedAt?: Date;
  module: string;
  category: ShipItemCategory;
  titleCustomer: string;
  whatChanged: string;
  whyItMatters: string;
  whoFor: string;
  talkTrack: string;
  availability?: string;
  evidenceLinks: EvidenceLink[];
  confidence: number;
  missingFields: string[];
  status: ShipItemStatus;
  ownerPm?: string;
  source?: {
    repo: string;
    prNumbers: number[];
    linearKeys: string[];
  };
}

export interface ShipItemDraft {
  titleCustomer?: string;
  category?: ShipItemCategory;
  module?: string;
  whatChanged?: string;
  whyItMatters?: string;
  whoFor?: string;
  talkTrack?: string;
  availability?: string;
  evidenceLinks?: EvidenceLink[];
  confidence?: number;
  missingFields?: string[];
}
