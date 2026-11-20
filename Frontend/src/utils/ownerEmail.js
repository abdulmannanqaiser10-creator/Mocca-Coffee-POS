import api from '../api/client';

async function postFormSubmitAjax(to, subject, message) {
  const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(to)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      _subject: subject,
      _template: 'table',
      _captcha: 'false',
      _honey: '',
      name: 'Mocca POS',
      email: 'noreply@mocca-pos.vercel.app',
      subject,
      message,
    }),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data, messageText: String(data.message || data.error || '') };
}

/**
 * Complete email delivery from the browser when the server cannot confirm send.
 * Success is returned only after FormSubmit AJAX reports success:true.
 */
export async function deliverOwnerEmailFallback(ownerEmail) {
  if (!ownerEmail?.client_fallback || !ownerEmail?.fallback?.to) {
    return ownerEmail;
  }

  const { to, subject, message } = ownerEmail.fallback;
  try {
    const { res, data, messageText } = await postFormSubmitAjax(to, subject, message);
    const needsActivation = /activat/i.test(messageText);
    const ok = data.success === true || data.success === 'true';

    if (needsActivation) {
      return {
        ...ownerEmail,
        success: false,
        needsActivation: true,
        client_fallback: false,
        error: `FormSubmit activation required for ${to}. Open Gmail (and Spam) and click Activate Form.`,
        message: `FormSubmit activation required for ${to}`,
        provider: 'client_formsubmit',
      };
    }

    if (!res.ok || !ok) {
      const smtpHint = Array.isArray(ownerEmail.serverErrors)
        ? ownerEmail.serverErrors.find((e) => /SMTP|BadCredentials|Username and Password/i.test(e))
        : null;
      return {
        ...ownerEmail,
        success: false,
        client_fallback: false,
        error:
          smtpHint ||
          messageText ||
          `Email delivery failed (${res.status}). Add a Gmail App Password under Admin → Settings.`,
      };
    }

    try {
      if (ownerEmail.notification_type && (ownerEmail.order_id || ownerEmail.shift_id)) {
        await api.post('/notifications/mark-sent', {
          notification_type: ownerEmail.notification_type,
          order_id: ownerEmail.order_id,
          shift_id: ownerEmail.shift_id,
          provider_message_id: `client-formsubmit-${Date.now()}`,
        });
      }
    } catch {
      /* non-blocking */
    }

    return {
      ...ownerEmail,
      success: true,
      client_fallback: false,
      message: `Notification emailed to ${to}`,
      provider: 'client_formsubmit',
    };
  } catch (err) {
    return {
      ...ownerEmail,
      success: false,
      client_fallback: false,
      error: err.message || 'Browser email delivery failed',
    };
  }
}
