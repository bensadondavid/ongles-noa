import { BookingProgress } from "@/components/pages/BookingProgress";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <BookingProgress />
      {children}
    </>
  );
}
