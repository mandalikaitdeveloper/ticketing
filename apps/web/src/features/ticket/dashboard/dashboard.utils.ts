import { toWibFields } from "@/lib/wib-datetime";

export const NO_DATA_TEXT = "Belum ada data";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"] as const;

/** "<d> hari <j> jam" from 24 hours, "<j> jam <m> menit" from 1 hour, else "<m> menit". A zero part is left out. */
export function formatDuration(totalMinutes: number): string {
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;
    if (days > 0) return hours > 0 ? `${days} hari ${hours} jam` : `${days} hari`;
    if (hours > 0) return minutes > 0 ? `${hours} jam ${minutes} menit` : `${hours} jam`;
    return `${minutes} menit`;
}

export const formatAverage = (minutes: number | null): string =>
    minutes === null ? NO_DATA_TEXT : formatDuration(minutes);

/** "Data pukul 10.00" in Asia/Jakarta. */
export function formatDataTime(generatedAt: Date | string): string {
    return `Data pukul ${toWibFields(generatedAt).time.replace(":", ".")}`;
}

/** "15 Jan 2027, 10.00" in Asia/Jakarta. */
export function formatTargetTime(value: Date | string): string {
    const { date, time } = toWibFields(value);
    const [year, month, day] = date.split("-");
    return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}, ${time.replace(":", ".")}`;
}
