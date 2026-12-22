/** ACCT-030: the rows both account surfaces show, in groups parted by a hairline. */
export interface AccountRow {
  readonly label: string;
  readonly run: () => void;
  readonly danger?: boolean;
}
export interface Account {
  /** Empty for a guest. */
  readonly email: string;
  /** ACCT-009: a guest's two ways to the account dialog; null with an account. */
  readonly guest: { readonly save: () => void; readonly signIn: () => void } | null;
  readonly groups: readonly (readonly AccountRow[])[];
}
