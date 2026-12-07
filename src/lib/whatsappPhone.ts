export const pickStudentPhone = (student: any): string => {
  if (!student) return '';
  return (
    student.parentPhone ||
    student.primaryPhone ||
    student.phone ||
    student.motherPhone ||
    student.emergencyContact ||
    ''
  );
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

export const parseWhatsAppApiResponse = async (response: Response): Promise<any> => {
  const raw = await response.text();
  try {
    return JSON.parse(raw);
  } catch {
    if (response.status === 413) {
      throw new Error('Attachment (PDF) is too large to send.');
    }
    if (response.status === 401) {
      throw new Error('WhatsApp is not linked or session expired. Please re-link in System Settings > WhatsApp API.');
    }
    throw new Error(`WhatsApp API error (HTTP ${response.status}). Check System Settings > WhatsApp API.`);
  }
};
