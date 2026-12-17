const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"] as const;
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"] as const;
const DAY_MS = 24 * 60 * 60 * 1000;
// 1970-01-01 was a Thursday (index 4).
const EPOCH_WEEKDAY = 4;

interface CalendarDate {
    year: number;
    month: number;
    day: number;
    weekday: number;
}

// The weekday comes from the date string with integer arithmetic. No Date object and no local zone can move the day (N7, AB6).
function readCalendarDate(value: string): CalendarDate {
    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    const day = Number(value.slice(8, 10));
    const dayNumber = Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
    return { year, month, day, weekday: (((dayNumber + EPOCH_WEEKDAY) % 7) + 7) % 7 };
}

export const holidayShortDateLabel = (value: string): string => {
    const { year, month, day } = readCalendarDate(value);
    return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
};

// "Jumat, 25 Des 2026", with "(akhir pekan)" after a Saturday or a Sunday.
export const holidayDateLabel = (value: string): string => {
    const { weekday } = readCalendarDate(value);
    const label = `${DAY_NAMES[weekday]}, ${holidayShortDateLabel(value)}`;
    return weekday === 0 || weekday === 6 ? `${label} (akhir pekan)` : label;
};

// `years` starts at the current year minus 1, so the current year is the second entry (api.md → Year options).
export const missingYearMessage = (year: number, years: readonly number[]): string =>
    year === years[1]
        ? `Hari libur tahun ${year} belum diisi.`
        : `Hari libur tahun ${year} belum diisi. Isi sebelum tahun itu dimulai.`;

export const holidayYearOptions = (years: readonly number[]): Array<{ value: number; label: string }> =>
    years.map((year) => ({ value: year, label: String(year) }));
