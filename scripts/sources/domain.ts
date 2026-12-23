// A domain of the knowledge base: a part of the site that one hand can keep, with its records, its code and its
// documents. Each has files of its own (docs/sources.md), so two domains can be worked on at once without a conflict:
//   scripts/sources/domains/<id>.ts   this description
//   sources/facts/<kind>/…            the facts of its records
//   sources/models/<id>.jsonl         its physics
//   sources/open/<id>.json            what is still without an origin
//   src/data/stated/<kind>.ts         what the page shows of it, written by the program

export interface RecordKind {
  /** Fields that are no figure of the thing: «measured[].by». What lies under them is none either. */
  notFigures?: readonly string[];
  /** Fields where null says something, as that a car has no such valve. Elsewhere null means that the site has nothing. */
  noneCounts?: readonly string[];
  /** Parts of the record beside which the page puts the source itself: «measured[]». */
  beside?: readonly string[];
  /**
   * The records of this kind take their sources and their unverified fields from the register, through the file that
   * «write» makes. Until then they keep lists of their own.
   */
  stated?: true;
}

export interface Domain {
  id: string;
  title: string;
  /** The records by the first word of their name: «cars», «engines». Texts are «articles/<folder>». */
  records: Readonly<Record<string, RecordKind>>;
  /** Files and folders of the code with physics in it. The longest path that covers a file decides whose it is. */
  code: readonly string[];
  /** The documents of the model and of the research. */
  docs: readonly string[];
}
