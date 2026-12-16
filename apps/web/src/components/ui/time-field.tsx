import type { ComponentProps } from "react";
import { Input } from "./input";

export function TimeField({ onValueChange, ...props }: Omit<ComponentProps<typeof Input>, "type" | "onChange"> & {
    onValueChange: (value: string) => void;
}) {
    return <Input {...props} type="text" inputMode="numeric" placeholder="JJ:MM" maxLength={5}
        onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 4);
            onValueChange(digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits);
        }} />;
}
