export interface WeeklyHighlight {
  title: string;
  whatChanged: string;
  whyItMatters: string;
  whoFor: string;
  talkTrack: string;
  links: string[];
}

export interface WeeklyBullet {
  title: string;
  detail: string;
  links: string[];
}

export interface InternalWeeklyBrief {
  title: string;
  highlights: WeeklyHighlight[];
  improvements: WeeklyBullet[];
  fixes: WeeklyBullet[];
  notesForGtm?: string[];
}

export interface CustomerWeeklyNotes {
  title: string;
  highlights: WeeklyBullet[];
  improvements: WeeklyBullet[];
  fixes: WeeklyBullet[];
}

export interface WeeklyDraftBundle {
  internal: InternalWeeklyBrief;
  customer: CustomerWeeklyNotes;
  clusters?: Array<{
    title: string;
    shipItemIds: string[];
    rationale?: string;
  }>;
}
