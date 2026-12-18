import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { startSsoLogin } from "../auth.sso";

interface AuthMessageCardProps {
  title: string;
  message: ReactNode;
  /** Label of the one primary action; it starts a new SSO login. Omit it to show no action. */
  actionLabel?: string;
}

/** Message page of the `(auth)` group: a centered card with one primary action and no sidebar. */
export function AuthMessageCard({ title, message, actionLabel }: AuthMessageCardProps) {
  return (
    <main className="flex min-h-screen w-full items-center justify-center px-4 py-12">
      <Card className="w-full max-w-[420px] text-center">
        <CardHeader>
          <h1 className="text-xl leading-none font-semibold">{title}</h1>
          <CardDescription>{message}</CardDescription>
        </CardHeader>
        {actionLabel && (
          <CardContent>
            <Button type="button" onClick={() => startSsoLogin()}>
              {actionLabel}
            </Button>
          </CardContent>
        )}
      </Card>
    </main>
  );
}
