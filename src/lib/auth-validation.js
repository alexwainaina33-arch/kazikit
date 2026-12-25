export const AUTH_LIMITS = {
  minPasswordLength: 8,
  maxPasswordLength: 128,
  maxNameLength: 120,
  maxPhoneLength: 40,
};

export function normalizeEmail(value) {
  return String(value ?? '').trim().toLocaleLowerCase();
}

export function validateEmail(value) {
  const email = normalizeEmail(value);
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function validateSignupInput({ name, email, phone = '', password } = {}) {
  const cleanName = String(name ?? '').trim();
  const cleanPhone = String(phone ?? '').trim();
  const cleanPassword = String(password ?? '');
  if (!cleanName) return 'Enter your full name.';
  if (cleanName.length > AUTH_LIMITS.maxNameLength) return `Name must be ${AUTH_LIMITS.maxNameLength} characters or fewer.`;
  const emailError = validateEmail(email);
  if (emailError) return emailError;
  if (cleanPhone.length > AUTH_LIMITS.maxPhoneLength) return `Phone number must be ${AUTH_LIMITS.maxPhoneLength} characters or fewer.`;
  if (cleanPassword.length < AUTH_LIMITS.minPasswordLength) return `Password must contain at least ${AUTH_LIMITS.minPasswordLength} characters.`;
  if (cleanPassword.length > AUTH_LIMITS.maxPasswordLength) return `Password must contain no more than ${AUTH_LIMITS.maxPasswordLength} characters.`;
  return null;
}
