/** Lets a create form open from anywhere, with text the person already typed. */
export type NewRecordProps = {
  initialName?: string;
  returnFocus?: string;
  /** Replaces the default confirmation after the record is saved. */
  onAdded?: (id: string) => void;
};

/** "Dana Maria Wells" becomes first name "Dana Maria", last name "Wells". */
export function splitName(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const lastName = words.length > 1 ? words.pop()! : '';
  return { firstName: words.join(' '), lastName };
}
