export const timeZone = 'Asia/Ho_Chi_Minh';

const dateFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone });

export function cinemaDate(value: string | Date): string {
  return dateFormatter.format(new Date(value));
}
