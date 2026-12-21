import { AUTO_LOGIN_STOPPED_MESSAGE, LOGOUT_INCOMPLETE_MESSAGE, LOGOUT_INCOMPLETE_TITLE, ssoErrorMessage } from "../auth.labels";
import { AUTO_LOGIN_STOPPED_REASON, LOGOUT_INCOMPLETE_REASON } from "../auth.sso";
import { AuthMessageCard } from "./auth-message-card";

export function SsoErrorPage({ reason }: { reason: string | undefined }) {
  // No login action: on a shared computer it could reuse the ERP session of the previous user.
  if (reason === LOGOUT_INCOMPLETE_REASON) {
    return <AuthMessageCard title={LOGOUT_INCOMPLETE_TITLE} message={LOGOUT_INCOMPLETE_MESSAGE} />;
  }
  return (
    <AuthMessageCard
      title="Tidak bisa masuk ke Ticketing"
      message={reason === AUTO_LOGIN_STOPPED_REASON ? AUTO_LOGIN_STOPPED_MESSAGE : ssoErrorMessage(reason)}
      actionLabel="Coba Lagi"
    />
  );
}
