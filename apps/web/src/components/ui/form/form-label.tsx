import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Props = HTMLAttributes<HTMLElement> & { as?: "label" | "legend" | "div"; htmlFor?: string };

export function FormLabel({ as: Part = "label", className, ...props }: Props) {
    return <Part className={cn("text-xs font-semibold text-muted-foreground", className)} {...props} />;
}
