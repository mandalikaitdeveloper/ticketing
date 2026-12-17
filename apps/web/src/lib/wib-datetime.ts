const wibDateTime = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function toWibFields(value: Date | string | null) {
    if (value === null) return { date: "", time: "" };
    const [date = "", time = ""] = wibDateTime.format(new Date(value)).split(" ");
    return { date, time };
}

export function parseWibTarget(date: string, time: string): string | undefined {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
    const target = `${date}T${time}:00+07:00`;
    const parsed = new Date(target);
    if (Number.isNaN(parsed.getTime()) || toWibFields(parsed).date !== date) return;
    return target;
}
