/** ACCT-030: the rows both account surfaces show, in groups parted by a hairline. */
export interface AccountRow {
  readonly label: string;
  readonly run: () => void;
  readonly danger?: boolean;
}
export interface Account {
  /** Empty for a guest. */
  readonly email: string;
  readonly groups: readonly (readonly AccountRow[])[];
}
