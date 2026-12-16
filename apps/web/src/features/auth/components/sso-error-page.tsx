import { ssoErrorMessage } from "../auth.labels";
import { AuthMessageCard } from "./auth-message-card";

export function SsoErrorPage({ reason }: { reason: string | undefined }) {
  return (
    <AuthMessageCard
      title="Tidak bisa masuk ke Ticketing"
      message={ssoErrorMessage(reason)}
      actionLabel="Coba lagi"
    />
  );
}
