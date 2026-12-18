type NamedPerson = { id: string; name: string; email: string };

const nameKey = (name: string) => name.trim().toLowerCase();

/**
 * Label of each person in a picker, by person id. A unique name stays as it is. Persons that share a name
 * (compared without case and surrounding spaces) get the email, so the options differ: "Nama · email".
 */
export function personLabels(people: readonly NamedPerson[]): Map<string, string> {
    const counts = new Map<string, number>();
    for (const person of people) counts.set(nameKey(person.name), (counts.get(nameKey(person.name)) ?? 0) + 1);
    return new Map(people.map((person) => [
        person.id,
        (counts.get(nameKey(person.name)) ?? 0) > 1 ? `${person.name.trim()} · ${person.email}` : person.name,
    ]));
}
