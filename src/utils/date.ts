/** Formats a date as MM/DD/YYYY (US format used on the original sample receipts). */
export function formatReceiptDate(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${mm}/${dd}/${date.getFullYear()}`;
}

/** Formats a time as hh:mm AM/PM. */
export function formatReceiptTime(date: Date): string {
  const hours24 = date.getHours();
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${String(hours12).padStart(2, '0')}:${minutes} ${suffix}`;
}
