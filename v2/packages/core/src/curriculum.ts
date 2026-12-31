import data from './curriculum.json';

export interface Topic {
  /** Stable: never change an ID once released, even if the name is corrected. */
  id: string;
  name: string;
  /** Spelling used by the original site, needed to import old progress. */
  legacyName?: string;
}

export interface Specification {
  id: string;
  board: string;
  name: string;
  topics: Topic[];
}

export interface Subject {
  id: string;
  name: string;
  specifications: Specification[];
}

export const curriculum: Subject[] = data;
