import toast from 'react-hot-toast';

export const exportToCSV = (data: any[], filename: string) => {
  if (!data || data.length === 0) {
    toast.error('No data available to export');
    return;
  }

  const headers = Array.from(new Set(data.flatMap((row) => Object.keys(row || {}))));
  const csvRows = [];

  // Header row
  csvRows.push(headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(','));

  // Data rows
  for (const row of data) {
    const values = headers.map((header) => {
      const raw = row?.[header] === null || row?.[header] === undefined ? '' : String(row[header]);
      // Escape formula prefixes (=, @, tabs, CR) AND '+' phone numbers like +9198...
      // Keep genuine negative numbers (e.g. -500.00) numeric
      const trimmed = raw.trim();
      const isNegativeNumber = /^-\d+(\.\d+)?$/.test(trimmed);
      const needsEscape =
        /^[\t\r=@+]/.test(raw) || /^[=@+]/.test(trimmed) || (trimmed.startsWith('-') && !isNegativeNumber);
      const safeVal = needsEscape ? `'${raw}` : raw;
      return `"${safeVal.replace(/"/g, '""')}"`;
    });
    csvRows.push(values.join(','));
  }

  // Prepend UTF-8 BOM so Microsoft Excel renders ₹ and Hindi text cleanly
  const csvString = '\uFEFF' + csvRows.join('\n');
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const safeFilename = String(filename || 'export').replace(/[\\/:*?"<>|\r\n]+/g, '_');
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${safeFilename}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
