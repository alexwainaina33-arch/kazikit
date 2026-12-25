const MONEY_REQUEST_PATTERNS = [
  /(?:pay|payment|fee|deposit|mpesa|m-pesa|mobile money)[^.!?]{0,70}(?:apply|application|interview|job|position|shortlist|recruitment|training)/i,
  /(?:apply|application|interview|job|position|shortlist|recruitment|training)[^.!?]{0,70}(?:fee|deposit|payment|mpesa|m-pesa|mobile money)/i,
  /(?:registration|processing|placement|security) fee/i,
];

const CREDENTIAL_REQUEST_PATTERNS = [
  /(?:share|send|provide|give)[^.!?]{0,45}\b(?:password|one[- ]time password|otp|pin)\b/i,
  /\b(?:password|one[- ]time password|otp|pin)\b[^.!?]{0,45}(?:share|send|provide|give)/i,
];

function listingText(job) {
  return [job?.title, job?.company, job?.description, ...(Array.isArray(job?.tags) ? job.tags : [])]
    .filter(value => typeof value === 'string')
    .join(' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function removeExplicitFeeDenials(text) {
  return text
    .replace(/\b(?:no|zero|without|never|does not require|do not pay|don't pay)[^.!?]{0,45}(?:application|registration|training|processing|placement|recruitment)?\s*(?:fee|fees|payment|deposit)\b/gi, ' ')
    .replace(/\b(?:fee|fees|payment|deposit)[^.!?]{0,35}\b(?:not required|is not required|are not required|never required)\b/gi, ' ');
}

export function analyzeJobSafety(job) {
  const text = listingText(job);
  const searchable = removeExplicitFeeDenials(text);
  const warnings = [];
  if (MONEY_REQUEST_PATTERNS.some(pattern => pattern.test(searchable))) {
    warnings.push({
      code: 'upfront-payment',
      title: 'Possible request for payment',
      detail: 'The listing mentions a fee, deposit or payment connected to recruitment. Do not pay to apply, interview or secure a job; verify directly with the employer.',
    });
  }
  if (CREDENTIAL_REQUEST_PATTERNS.some(pattern => pattern.test(searchable))) {
    warnings.push({
      code: 'credential-request',
      title: 'Sensitive credentials requested',
      detail: 'The listing appears to ask for a password, PIN or one-time code. Never share account credentials or OTPs with a recruiter.',
    });
  }
  return warnings;
}
