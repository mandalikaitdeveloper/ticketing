const COUNTER_CAP = 99;

/** Badge text: nothing for 0 or null, "99+" above 99. */
export function counterLabel(count: number | null): string | null {
    if (count === null || count === 0) return null;
    return count > COUNTER_CAP ? `${COUNTER_CAP}+` : String(count);
}

export const counterAccessibleName = (title: string, count: number): string =>
    count > COUNTER_CAP
        ? `${title}, lebih dari ${COUNTER_CAP} perlu ditindaklanjuti`
        : `${title}, ${count} perlu ditindaklanjuti`;
