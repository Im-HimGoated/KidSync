const { validateSignIn, signInErrorKey } = require('./sign-in');
const redirect = 'https://kid-sync-delta.vercel.app/';

// Match the website's minimum; the server remains authoritative for password policy.
function validateSignUp(email, password, confirmation) {
  const errors = validateSignIn(email, password);
  if (password && password.length < 8) errors.password = 'passwordShort';
  if (!confirmation) errors.confirmation = 'confirmationRequired';
  else if (password !== confirmation) errors.confirmation = 'passwordMismatch';
  return errors;
}

async function createAccount(client, email, password, confirmation, fromExpoGo = false) {
  if (Object.keys(validateSignUp(email, password, confirmation)).length) {
    const error = new Error('Invalid sign-up fields');
    error.code = 'INVALID_FIELDS';
    throw error;
  }
  // This marker selects a template only. Older signup clients still get links.
  const options = { emailRedirectTo: redirect, data: { kidssync_signup_code: 'v1' } };
  if (fromExpoGo === true) options.data.kidssync_signup_client = 'expo-go';
  const { data, error } = await client.auth.signUp({ email: email.trim(), password, options });
  if (error) throw error;
  if (!data?.user) throw new Error('Account creation did not complete');
  // No session means verification is still required, including privacy-preserving
  // responses for an existing email. Never claim that the user is signed in.
  const result = { status: data.session ? 'signedIn' : 'confirmation', email: email.trim() };
  if (!data.session) result.usesSignupCode = true;
  if (!data.session && Array.isArray(data.user.identities) && !data.user.identities.length) {
    result.automaticSignIn = false;
  }
  return result;
}

function signUpErrorKey(error) {
  if (error?.code === 'weak_password') return 'weakPassword';
  if (error?.code === 'email_address_invalid') return 'emailInvalid';
  if (error?.code === 'user_already_exists' || error?.code === 'email_exists') return 'alreadyRegistered';
  if (error?.code === 'signup_disabled' || error?.code === 'email_provider_disabled') return 'signupDisabled';
  return signInErrorKey(error);
}

async function verifySignupCode(client, address, code) {
  const email = address.trim().toLowerCase();
  if (validateSignIn(email, '').email || typeof code !== 'string' || !/^\d{8}$/.test(code)) {
    throw Object.assign(new Error('Invalid email or code format'), { code: 'invalid_signup_code' });
  }
  const { data, error } = await client.auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) throw error;
  const account = data?.session?.user;
  if (!account?.id || account.email?.toLowerCase() !== email) throw new Error('Signup verification incomplete');
}

async function resendSignupCode(client, address) {
  const email = address.trim().toLowerCase();
  if (validateSignIn(email, '').email) throw new Error('Invalid email');
  const { error } = await client.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirect } });
  if (error) throw error;
}

function signupCodeErrorKey(error, resend = false) {
  const key = signInErrorKey(error);
  if (key === 'rateLimited' || key === 'connectionFailed') return key;
  if (resend) return 'resendFailed';
  if (error?.code === 'otp_expired') return 'codeExpired';
  if (error?.code === 'invalid_signup_code' || error?.code === 'invalid_credentials'
    || error?.status === 403 || error?.status === 400) return 'codeInvalid';
  return 'codeFailed';
}

module.exports = { validateSignUp, createAccount, signUpErrorKey, verifySignupCode, resendSignupCode, signupCodeErrorKey };
