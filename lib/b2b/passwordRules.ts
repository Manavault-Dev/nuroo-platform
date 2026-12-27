/** A new password needs 8 characters with a letter and a digit. Sign-in accepts what exists. */
export function isStrongPassword(password: string): boolean {
  return password.length >= 8 && /\p{L}/u.test(password) && /\d/.test(password)
}

/** 0 for an empty field, then 1 (weak) to 4 (strong) for the meter under the field. */
export function passwordScore(password: string): 0 | 1 | 2 | 3 | 4 {
  if (!password) return 0
  if (!isStrongPassword(password)) return 1
  const long = password.length >= 12
  const mixed = /[^\p{L}\d]/u.test(password) || /(\p{Ll}.*\p{Lu}|\p{Lu}.*\p{Ll})/u.test(password)
  return long && mixed ? 4 : long || mixed ? 3 : 2
}
