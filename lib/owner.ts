// The account owner is whoever is signed in with one of the emails listed in
// the OWNER_EMAIL secret (comma-separated). This only gates the approvals
// screen; it does not affect anything regular users see.
export function isOwner(email: string | null | undefined) {
  const raw = process.env.OWNER_EMAIL?.trim().toLowerCase()
  if (!raw || !email) return false
  const allowed = raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
  return allowed.includes(email.trim().toLowerCase())
}
