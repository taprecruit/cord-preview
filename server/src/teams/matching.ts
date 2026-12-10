// How a platform user is matched to a person in the Teams directory, shared
// by notification delivery and the GraphQL fields so both give the same
// answer: an explicit link wins, otherwise a single directory user in the
// connected tenant with the same email. An ambiguous email is not a match.
export function chooseTeamsUser<T>(
  linked: T | null | undefined,
  emailMatches: readonly T[],
): T | null {
  if (linked) {
    return linked;
  }
  return emailMatches.length === 1 ? emailMatches[0] : null;
}
