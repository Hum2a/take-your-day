// Resend HTTP API. Shared by magic-link sign-in and, later, reminders.
// The caller passes the API key and the from-address. This module does not
// read Worker bindings or process.env, and it does not put the key or the
// response body into errors.

export const DEFAULT_AUTH_EMAIL_FROM = 'Take Your Day <reminders@humza.website>'

export interface OutboundEmail {
  to: string
  subject: string
  html: string
  text: string
}

export async function sendResendEmail(options: {
  apiKey: string
  from: string
  email: OutboundEmail
}): Promise<void> {
  let response: Response
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: options.from,
        to: [options.email.to],
        subject: options.email.subject,
        html: options.email.html,
        text: options.email.text,
      }),
    })
  } catch {
    throw new Error('Resend request failed')
  }
  if (!response.ok) {
    throw new Error(`Resend rejected the message (${response.status})`)
  }
}
