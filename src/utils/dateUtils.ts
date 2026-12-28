export const formatDdMmYyyy = (rawVal?: string): string => {
  const clean = (rawVal || '').split('T')[0].trim();
  if (!clean) return '';
  const p = clean.split('-');
  if (p.length === 3 && parseInt(p[0], 10) > 1000) return `${p[2]}-${p[1]}-${p[0]}`;
  return clean;
};

export const formatDOBDisplay = (dobStr?: string): string => {
  if (!dobStr) return '-';
  const clean = dobStr.split('T')[0].trim();
  const parts = clean.split('-');
  if (parts.length === 3 && parseInt(parts[0], 10) > 1000) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return clean.replace(/-/g, '/');
};

export const dobToWords = (dobStr?: string): string => {
  if (!dobStr) return '';
  const clean = dobStr.split('T')[0].trim();
  let year = 0;
  let month = 0;
  let day = 0;
  const parts = clean.split('-');
  if (parts.length === 3) {
    if (parseInt(parts[0], 10) > 1000) {
      year = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
      day = parseInt(parts[2], 10);
    } else {
      day = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
      year = parseInt(parts[2], 10);
    }
  } else if (clean.includes('/')) {
    const p2 = clean.split('/');
    if (p2.length === 3) {
      if (parseInt(p2[0], 10) > 1000) {
        year = parseInt(p2[0], 10);
        month = parseInt(p2[1], 10);
        day = parseInt(p2[2], 10);
      } else {
        day = parseInt(p2[0], 10);
        month = parseInt(p2[1], 10);
        year = parseInt(p2[2], 10);
      }
    }
  }
  const probe = new Date(year, month - 1, day);
  if (
    !year ||
    !month ||
    !day ||
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return clean;
  }
  const days = [
    'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth',
    'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth', 'Twentieth',
    'Twenty First', 'Twenty Second', 'Twenty Third', 'Twenty Fourth', 'Twenty Fifth', 'Twenty Sixth', 'Twenty Seventh', 'Twenty Eighth', 'Twenty Ninth', 'Thirtieth', 'Thirty First',
  ];
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'SevenTy', 'Eighty', 'Ninety'].map(x => x === 'SevenTy' ? 'Seventy' : x);

  const twoDigitWords = (n: number): string => {
    if (n <= 0) return '';
    if (n < 10) return units[n];
    if (n < 20) return teens[n - 10];
    return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + units[n % 10] : '');
  };

  let yearStr = '';
  if (year >= 2000 && year < 2100) {
    yearStr = 'Two Thousand' + (year % 100 > 0 ? ' ' + twoDigitWords(year % 100) : '');
  } else if (year >= 1900 && year < 2000) {
    yearStr = 'Nineteen Hundred' + (year % 100 > 0 ? ' ' + twoDigitWords(year % 100) : '');
  } else {
    yearStr = year.toString();
  }

  return `${days[day - 1]} ${months[month - 1]} ${yearStr.trim()}`;
};
