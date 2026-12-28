export interface TelegramLeadAlertInput {
  name: string;
  email: string;
  subject: string;
  content: string;
}

const MAX_CONTENT_PREVIEW_LENGTH = 500;
const TELEGRAM_TIMEOUT_MS = 5000;

const escapeTelegramHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const formatContentPreview = (rawContent: string): string => {
  const normalized = rawContent.trim();
  if (normalized.length <= MAX_CONTENT_PREVIEW_LENGTH) {
    return normalized;
  }
  return `${normalized.slice(0, MAX_CONTENT_PREVIEW_LENGTH).trimEnd()}...`;
};

/**
 * Sends a non-blocking Telegram notification for newly submitted contact leads.
 * Silently returns when TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not configured.
 */
export const sendTelegramLeadAlert = async (
  lead: TelegramLeadAlertInput
): Promise<void> => {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    return;
  }

  const preview = formatContentPreview(lead.content);
  const text = [
    '<b>New Portfolio Lead (aubi.dev)</b>',
    '',
    `<b>Name:</b> ${escapeTelegramHtml(lead.name)}`,
    `<b>Email:</b> ${escapeTelegramHtml(lead.email)}`,
    `<b>Subject:</b> ${escapeTelegramHtml(lead.subject)}`,
    '',
    '<b>Message:</b>',
    escapeTelegramHtml(preview),
  ]
    .join('\n')
    .slice(0, 4000);

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
    });

    if (!response.ok) {
      console.warn(`[Telegram Notify Warning] HTTP ${response.status}`);
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'Unknown error';
    console.warn(`[Telegram Notify Warning] ${reason}`);
  }
};
