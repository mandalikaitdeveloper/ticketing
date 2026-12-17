import type { ComponentProps } from "react";
import * as Radio from "@radix-ui/react-radio-group";
import { Circle } from "lucide-react";
import { cn } from "@/lib/utils";

export const RadioGroup = Radio.Root;

export function RadioGroupItem({ className, ...props }: ComponentProps<typeof Radio.Item>) {
    return (
        <Radio.Item
            {...props}
            className={cn("inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-muted-foreground bg-background text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", className)}
        >
            <Radio.Indicator><Circle aria-hidden="true" className="size-2 fill-current" /></Radio.Indicator>
        </Radio.Item>
    );
}
