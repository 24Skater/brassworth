/**
 * Mail providers people commonly have, with the SMTP settings each publishes.
 * Picking one fills the form; every field stays editable afterwards.
 *
 * No Microsoft 365 / Outlook.com entry on purpose: Microsoft has retired
 * password sign-in for SMTP, so a preset would only ever fail. See M365_NOTE.
 */
export interface EmailPreset {
  id: string;
  label: string;
  host: string;
  port: number;
  /** True for implicit TLS (usually 465); false means STARTTLS on 587. */
  secure: boolean;
  /** Filled in when the provider uses a fixed username. */
  username?: string;
  help: string;
}

export const EMAIL_PRESETS: readonly EmailPreset[] = [
  {
    id: 'gmail',
    label: 'Gmail',
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    help: 'Turn on 2-Step Verification for the Google account, then create an app password at myaccount.google.com/apppasswords. Use your full Gmail address as the username and the app password, not your normal one.',
  },
  {
    id: 'zoho',
    label: 'Zoho Mail',
    host: 'smtp.zoho.com',
    port: 465,
    secure: true,
    help: 'Use your full Zoho address. With two-factor sign-in on, create an application-specific password. Accounts in the EU or India use smtp.zoho.eu or smtp.zoho.in.',
  },
  {
    id: 'icloud',
    label: 'iCloud Mail',
    host: 'smtp.mail.me.com',
    port: 587,
    secure: false,
    help: 'Create an app-specific password at account.apple.com under Sign-In and Security. Use your full iCloud address as the username.',
  },
  {
    id: 'fastmail',
    label: 'Fastmail',
    host: 'smtp.fastmail.com',
    port: 465,
    secure: true,
    help: 'Create an app password in Fastmail under Settings → Privacy & Security, with SMTP access. Use your full Fastmail address as the username.',
  },
  {
    id: 'sendgrid',
    label: 'SendGrid',
    host: 'smtp.sendgrid.net',
    port: 587,
    secure: false,
    username: 'apikey',
    help: 'The username is the word apikey. The password is an API key with Mail Send permission. The from address must be a verified sender.',
  },
  {
    id: 'mailgun',
    label: 'Mailgun',
    host: 'smtp.mailgun.org',
    port: 587,
    secure: false,
    help: 'Use the SMTP credentials from your sending domain in Mailgun. Domains in the EU region use smtp.eu.mailgun.org.',
  },
  {
    id: 'postmark',
    label: 'Postmark',
    host: 'smtp.postmarkapp.com',
    port: 587,
    secure: false,
    help: 'Use your Server API token as both the username and the password. The from address must be a confirmed sender signature.',
  },
  {
    id: 'ses',
    label: 'Amazon SES',
    host: 'email-smtp.us-east-1.amazonaws.com',
    port: 587,
    secure: false,
    help: 'Change us-east-1 in the host to the region your SES account is in. Use SMTP credentials created in the SES console, not your AWS access keys.',
  },
  {
    id: 'brevo',
    label: 'Brevo',
    host: 'smtp-relay.brevo.com',
    port: 587,
    secure: false,
    help: 'Use the SMTP login shown in Brevo under SMTP & API as the username, and an SMTP key as the password.',
  },
  {
    id: 'resend',
    label: 'Resend',
    host: 'smtp.resend.com',
    port: 465,
    secure: true,
    username: 'resend',
    help: 'The username is the word resend. The password is a Resend API key. The from address must be on a domain you verified in Resend.',
  },
  {
    id: 'custom',
    label: 'Custom SMTP',
    host: '',
    port: 587,
    secure: false,
    help: 'Any SMTP server. Port 465 usually means "Use TLS from the start"; 587 and 25 usually upgrade with STARTTLS.',
  },
];

export const M365_NOTE =
  'Using Microsoft 365 or Outlook.com? Microsoft has retired password sign-in for SMTP, so it cannot be set up here directly. Send through a relay provider such as SendGrid, Brevo or Resend, or choose Custom SMTP and point it at a Microsoft 365 connector.';

export const presetById = (id: string): EmailPreset | undefined =>
  EMAIL_PRESETS.find((preset) => preset.id === id);
