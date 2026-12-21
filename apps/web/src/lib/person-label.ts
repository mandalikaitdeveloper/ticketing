type NamedPerson = { id: string; name: string; email?: string; staff_hint?: string };

const nameKey = (name: string) => name.trim().toLowerCase();

/**
 * Label of each person in a picker, by person id. A unique name stays as it is. Persons that share a name
 * get the email when available, otherwise the job title supplied by the assignment picker.
 */
export function personLabels(people: readonly NamedPerson[]): Map<string, string> {
    const counts = new Map<string, number>();
    for (const person of people) counts.set(nameKey(person.name), (counts.get(nameKey(person.name)) ?? 0) + 1);
    const labels = new Map<string, string>();
    const idsByLabel = new Map<string, string[]>();
    for (const person of people) {
        const hint = person.email || person.staff_hint;
        const label = counts.get(nameKey(person.name)) === 1 || !hint ? person.name : `${person.name.trim()} · ${hint}`;
        labels.set(person.id, label);
        const key = nameKey(label);
        const ids = idsByLabel.get(key) ?? [];
        ids.push(person.id);
        idsByLabel.set(key, ids);
    }
    // Two people can share a title and department, or have neither on file.
    for (const ids of idsByLabel.values()) {
        if (ids.length < 2) continue;
        const prefixes = new Set(ids.map((id) => id.slice(0, 8)));
        for (const id of ids) {
            const code = prefixes.size === ids.length ? id.slice(0, 8) : id;
            labels.set(id, `${labels.get(id)!.trim()} · ID ${code}`);
        }
    }
    return labels;
}
