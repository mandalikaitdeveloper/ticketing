import { AuthMessageCard } from "./auth-message-card";

export function SignedOutPage() {
  return (
    <AuthMessageCard
      title="Anda sudah keluar"
      message="Sesi Ticketing dan ERP Anda sudah berakhir."
      actionLabel="Masuk lagi"
    />
  );
}
