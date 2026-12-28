export const extractPhoneDigitsLast10 = (raw: string): string => {
  const first = String(raw || '').split(/[/,;|\n]/)[0].trim();
  const digits = first.replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.length === 10 ? digits : digits.slice(-10);
};

export const buildPhoneLookupVariants = (raw: string): string[] => {
  const trimmed = String(raw || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 10) return [];
  const last10 = digits.length === 10 ? digits : digits.slice(-10);
  return Array.from(
    new Set(
      [
        trimmed,
        digits,
        last10,
        `+${digits}`,
        `+91${last10}`,
        `91${last10}`,
        `0${last10}`,
        `+91 ${last10}`,
      ].filter((v) => v && v.replace(/\D/g, '').length >= 10)
    )
  ).slice(0, 10);
};

export const isEmailLike = (raw: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw || '').trim());

export const pickStudentPhone = (student: any): string => {
  if (!student) return '';
  const candidates = [
    student.parentPhone,
    student.primaryPhone,
    student.phone,
    student.motherPhone,
    student.emergencyContact,
  ];
  for (const cand of candidates) {
    if (cand && formatWhatsAppPhone(String(cand))) {
      return String(cand).trim();
    }
  }
  return '';
};

/**
 * Formats an Indian or international phone number into WhatsApp digits without '+'
 * Correctly handles 10-digit numbers that themselves start with "91" (e.g. 9123456789 -> 919123456789).
 */
export const formatWhatsAppPhone = (raw: string): string => {
  const firstCandidate = String(raw || '').split(/[/,;|\n]/)[0].trim();
  let digits = firstCandidate.replace(/\D/g, '');

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.length === 13 && digits.startsWith('910')) {
    digits = `91${digits.slice(3)}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    digits = `91${digits}`;
  }

  if (digits.length < 10 || digits.length > 15) {
    return '';
  }
  return digits;
};

export const getErpAuthHeaders = (extraHeaders: Record<string, string> = {}): Record<string, string> => {
  const headers: Record<string, string> = { ...extraHeaders };
  try {
    const raw = localStorage.getItem('authUser') || sessionStorage.getItem('authUser');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.id) headers['x-erp-user-id'] = String(parsed.id);
    }
  } catch {
    // ignore storage errors
  }
  return headers;
};

export const parseWhatsAppApiResponse = async (response: Response): Promise<any> => {
  const raw = await response.text();
  try {
    return JSON.parse(raw);
  } catch {
    if (response.status === 413) {
      throw new Error('Attachment (PDF) is too large to send.');
    }
    if (response.status === 401) {
      throw new Error('WhatsApp session expired or unauthorized. Check login & WhatsApp API setup.');
    }
    throw new Error(`WhatsApp API error (HTTP ${response.status}). Check System Settings > WhatsApp API.`);
  }
};
