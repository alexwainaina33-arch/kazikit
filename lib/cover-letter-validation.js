export const TONES = Object.freeze({
  professional: 'formal and professional, suitable for a corporate Kenyan employer',
  confident: 'confident and direct, assertive about achievements, suitable for a sales or marketing role',
  warm: 'warm, genuine and personable, suitable for NGO or development-sector roles',
  concise: 'short, punchy and direct, suitable for a technology company or startup',
})

export function validateCoverLetterInput({ jobDescription, company, role, tone }) {
  if (typeof jobDescription !== 'string' || jobDescription.trim().length < 80 || jobDescription.trim().length > 12000) {
    return 'Paste a job description between 80 and 12,000 characters.'
  }
  if (company !== undefined && (typeof company !== 'string' || company.length > 160)) {
    return 'Company name is too long.'
  }
  if (role !== undefined && (typeof role !== 'string' || role.length > 160)) {
    return 'Role name is too long.'
  }
  if (typeof tone !== 'string' || !Object.hasOwn(TONES, tone)) {
    return 'Choose a valid writing tone.'
  }
  return null
}
