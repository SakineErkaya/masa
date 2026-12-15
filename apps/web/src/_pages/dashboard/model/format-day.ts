// The dates are plain calendar days, so they are formatted in UTC: no time zone can shift them
const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("tr-TR", { ...options, timeZone: "UTC" });
  return (date: string) => formatter.format(new Date(`${date}T00:00:00Z`));
};

export const weekday = format({ weekday: "short" });
export const shortDay = format({ day: "numeric", month: "short" });
export const longDay = format({ day: "numeric", month: "long", weekday: "long" });
