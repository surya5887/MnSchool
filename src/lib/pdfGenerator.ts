import jsPDF from 'jspdf';
import { pickStudentPhone } from './whatsappPhone';

export const generateNativePdfReceiptBase64 = async (
  student: any,
  transaction: any,
  classNameStr: string,
  settings: any
): Promise<string> => {
  const cleanPdfText = (val: any, fallback = 'N/A'): string => {
    const str = String(val ?? '').replace(/₹/g, 'Rs.').trim();
    return str || fallback;
  };
  const doc = new jsPDF('p', 'mm', 'a4');
  
  // Settings
  const schoolName = cleanPdfText(settings?.schoolName || settings?.name, 'M.N. PUBLIC SCHOOL');
  const recognitionText = cleanPdfText(settings?.recognitionText, 'Recognition from UP Board (CBSE Pattern for English Medium)');
  const email = cleanPdfText(settings?.email, 'info@yourschool.com');
  const phone = cleanPdfText(settings?.phone, '8477025152');
  const address = cleanPdfText(settings?.address, 'Your School Address Here');
  
  const marginLeft = 15;
  const marginTop = 20;
  
  // Header Box
  doc.setDrawColor(185, 28, 28);
  doc.setLineWidth(1);
  doc.line(marginLeft, marginTop + 35, 210 - marginLeft, marginTop + 35);

  const logoUrl = settings?.logoUrl || settings?.logo || "/images/logo_circular.png";
  
  const loadImgWithFallback = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "Anonymous";
      const timeoutId = setTimeout(() => reject(new Error('timeout')), 2000);
      img.onload = () => {
        clearTimeout(timeoutId);
        resolve(img);
      };
      img.onerror = (err) => {
        clearTimeout(timeoutId);
        reject(err);
      };
      img.src = src;
    });

  try {
    let img: HTMLImageElement;
    try {
      img = await loadImgWithFallback(logoUrl);
    } catch {
      if (logoUrl !== '/images/logo_circular.png') {
        img = await loadImgWithFallback('/images/logo_circular.png');
      } else {
        throw new Error('logo failed');
      }
    }
    
    // Resize image to max 200x200 to keep PDF size small
    const MAX_SIZE = 200;
    let width = img.width;
    let height = img.height;
    if (width > MAX_SIZE || height > MAX_SIZE) {
      const ratio = Math.min(MAX_SIZE / width, MAX_SIZE / height);
      width = width * ratio;
      height = height * ratio;
    }
    
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/png');
      doc.addImage(dataUrl, 'PNG', marginLeft, marginTop, 25, 25);
    }
  } catch (e) {
    console.warn("Could not load logo for PDF generation");
  }

  // School Texts
  doc.setTextColor(185, 28, 28);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(schoolName.length > 32 ? 17 : 22);
  doc.text(doc.splitTextToSize(schoolName, 145)[0], marginLeft + 35, marginTop + 8);
  
  doc.setTextColor(30, 58, 138);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(doc.splitTextToSize(recognitionText, 145)[0], marginLeft + 35, marginTop + 15);
  
  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(`Email: ${email}   |   Mobile No.: ${phone}`, marginLeft + 35, marginTop + 22);
  doc.text(doc.splitTextToSize(address, 145).slice(0, 2), marginLeft + 35, marginTop + 28);

  // Title
  doc.setTextColor(30, 58, 138);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("FEE RECEIPT", 105, marginTop + 45, { align: "center" });
  doc.setLineWidth(0.5);
  doc.line(90, marginTop + 46, 120, marginTop + 46);

  // Details
  doc.setTextColor(0, 0, 0);
  doc.setFontSize(10);
  let y = marginTop + 55;
  const col1X = marginLeft;
  const col2X = 110;

  const studentFullName = cleanPdfText([student?.firstName, student?.lastName].filter(Boolean).join(' '), 'N/A');
  const fatherFullName = cleanPdfText(student?.parentName, 'N/A');
  const classSafe = cleanPdfText(classNameStr, 'N/A');
  const paymentModeSafe = cleanPdfText(transaction?.paymentMethod, 'Cash');
  const receiptNoSafe = cleanPdfText(transaction?.receiptNo || transaction?.id?.substring(0, 8)?.toUpperCase(), 'N/A');
  const admNoSafe = cleanPdfText(student?.admissionNo, 'N/A');

  doc.setFont("helvetica", "bold");
  doc.text("Receipt No:", col1X, y);
  doc.setFont("helvetica", "normal");
  doc.text(doc.splitTextToSize(receiptNoSafe, 60)[0], col1X + 25, y);
  
  doc.setFont("helvetica", "bold");
  doc.text("Class:", col2X, y);
  doc.setFont("helvetica", "normal");
  doc.text(doc.splitTextToSize(classSafe, 56)[0], col2X + 25, y);
  y += 7;

  doc.setFont("helvetica", "bold");
  doc.text("Date:", col1X, y);
  doc.setFont("helvetica", "normal");
  const parseTxnDate = (raw: any): Date => {
    const s = String(raw || '').trim();
    const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymd) return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    return new Date(s);
  };
  const parsedTxnDate = parseTxnDate(transaction.date);
  doc.text(isNaN(parsedTxnDate.getTime()) ? 'N/A' : parsedTxnDate.toLocaleDateString('en-IN'), col1X + 25, y);
  
  doc.setFont("helvetica", "bold");
  doc.text("Roll No:", col2X, y);
  doc.setFont("helvetica", "normal");
  doc.text(cleanPdfText(student?.rollNumber, 'N/A'), col2X + 25, y);
  y += 7;

  doc.setFont("helvetica", "bold");
  doc.text("Student Name:", col1X, y);
  doc.setFont("helvetica", "normal");
  doc.text(doc.splitTextToSize(studentFullName, 58)[0], col1X + 28, y);
  
  doc.setFont("helvetica", "bold");
  doc.text("Admission No:", col2X, y);
  doc.setFont("helvetica", "normal");
  doc.text(doc.splitTextToSize(admNoSafe, 54)[0], col2X + 28, y);
  y += 7;

  doc.setFont("helvetica", "bold");
  doc.text("Father's Name:", col1X, y);
  doc.setFont("helvetica", "normal");
  doc.text(doc.splitTextToSize(fatherFullName, 58)[0], col1X + 28, y);
  
  doc.setFont("helvetica", "bold");
  doc.text("Payment Mode:", col2X, y);
  doc.setFont("helvetica", "normal");
  doc.text(doc.splitTextToSize(paymentModeSafe, 54)[0], col2X + 28, y);
  y += 7;

  doc.setFont("helvetica", "bold");
  doc.text("Mobile No:", col1X, y);
  doc.setFont("helvetica", "normal");
  doc.text(cleanPdfText(pickStudentPhone(student), 'N/A'), col1X + 28, y);

  const runningBalNum = Math.round((Number(transaction.runningBalance) || 0) * 100) / 100;
  if (transaction.runningBalance !== undefined && runningBalNum > 0) {
    doc.setFont("helvetica", "bold");
    doc.text("Pending Dues:", col2X, y);
    doc.setFont("helvetica", "normal");
    doc.text(`Rs. ${runningBalNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, col2X + 28, y);
  } else if (transaction.runningBalance !== undefined && runningBalNum < 0) {
    doc.setFont("helvetica", "bold");
    doc.text("Advance Bal:", col2X, y);
    doc.setFont("helvetica", "normal");
    doc.text(`Rs. ${Math.abs(runningBalNum).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, col2X + 28, y);
  }
  y += 12;

  const descLines = doc.splitTextToSize(cleanPdfText(transaction.description, 'Fee Payment'), 110);
  const row1Height = Math.max(8, descLines.length * 4.5 + 3.5);

  // Table Header
  doc.setFillColor(240, 240, 240);
  doc.setDrawColor(0, 0, 0);
  doc.rect(marginLeft, y, 180, 8, "FD");
  doc.setFont("helvetica", "bold");
  doc.text("S.No", marginLeft + 5, y + 5);
  doc.text("Particulars", marginLeft + 25, y + 5);
  doc.text("Amount (Rs)", marginLeft + 145, y + 5);
  
  // Lines
  doc.line(marginLeft + 20, y, marginLeft + 20, y + 8 + row1Height);
  doc.line(marginLeft + 140, y, marginLeft + 140, y + 8 + row1Height);
  
  y += 8;
  doc.rect(marginLeft, y, 180, row1Height); // row 1
  
  // Table Body
  const txnAmountNum = Math.round((Number(transaction.amount) || 0) * 100) / 100;
  const formattedTxnAmount = txnAmountNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  doc.setFont("helvetica", "normal");
  doc.text("1", marginLeft + 8, y + 5);
  doc.text(descLines, marginLeft + 25, y + 5);
  doc.text(formattedTxnAmount, marginLeft + 175, y + 5, { align: "right" });
  
  y += row1Height;
  doc.rect(marginLeft, y, 180, 8); // row 2 total
  doc.line(marginLeft + 140, y, marginLeft + 140, y + 8);
  
  doc.setFont("helvetica", "bold");
  doc.text("Total Received", marginLeft + 135, y + 5, { align: "right" });
  doc.text(formattedTxnAmount, marginLeft + 175, y + 5, { align: "right" });

  y += 15;
  // Footer
  doc.setFont("helvetica", "bold");
  doc.text("Amount in words:", marginLeft, y);
  doc.setFont("helvetica", "normal");
  const wordsLines = doc.splitTextToSize(numToWords(txnAmountNum), 140);
  doc.text(wordsLines, marginLeft + 35, y);

  const wordsBottomY = y + Math.max(1, wordsLines.length) * 5;
  const footerY = Math.max(wordsBottomY + 14, y + 20);

  doc.setFont("helvetica", "italic");
  doc.setFontSize(8);
  doc.text("* This is a computer generated receipt.", marginLeft, footerY + 1);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("_________________________", 140, footerY - 5);
  doc.setFont("helvetica", "bold");
  doc.text("Authorized Signatory", 148, footerY + 1);

  return doc.output('datauristring');
};

const numToWords = (amount: number): string => {
  const single = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const double = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', 'Ten', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const safeAmt = Math.abs(Number(amount) || 0);
  if (safeAmt === 0) return 'Rupees Zero Only';

  const formatTens = (num: number): string => {
    const n = Math.floor(num) % 100;
    if (n < 10) return single[n] || '';
    if (n < 20) return double[n - 10] || '';
    const t = Math.floor(n / 10);
    const u = n % 10;
    return (tens[t] || '') + (u !== 0 ? ' ' + (single[u] || '') : '');
  };

  const formatHundreds = (num: number): string => {
    const n = Math.floor(num) % 1000;
    if (n > 99) {
      const h = Math.floor(n / 100);
      const rem = n % 100;
      return (single[h] || '') + ' Hundred' + (rem !== 0 ? ' ' + formatTens(rem) : '');
    }
    return formatTens(n);
  };

  const integerToWords = (n: number): string => {
    let val = Math.floor(n);
    if (val === 0) return '';
    let out = '';
    if (val > 9999999) {
      const cr = Math.floor(val / 10000000);
      out += (cr > 999 ? integerToWords(cr) : formatHundreds(cr)) + ' Crore ';
      val %= 10000000;
    }
    if (val > 99999) {
      const l = Math.floor(val / 100000);
      out += formatTens(l) + ' Lakh ';
      val %= 100000;
    }
    if (val > 999) {
      const th = Math.floor(val / 1000);
      out += formatTens(th) + ' Thousand ';
      val %= 1000;
    }
    if (val > 0) {
      out += formatHundreds(val);
    }
    return out.trim();
  };

  const rupees = Math.floor(safeAmt);
  const paise = Math.round((safeAmt - rupees) * 100);
  const rupeesWords = rupees > 0 ? integerToWords(rupees) : 'Zero';
  if (paise > 0) {
    return `Rupees ${rupeesWords} And ${formatTens(paise)} Paise Only`;
  }
  return `Rupees ${rupeesWords} Only`;
};
