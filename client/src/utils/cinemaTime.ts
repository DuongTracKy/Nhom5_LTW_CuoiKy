export const timeZone = 'Asia/Ho_Chi_Minh';

export function cinemaDate(value: string | Date): string {
  return new Date(value).toLocaleDateString('sv-SE', { timeZone });
}
