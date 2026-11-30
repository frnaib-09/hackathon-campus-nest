import { Suspense } from "react";

export const metadata = { title: "Check in · Campus Nest Booking" };

export default function CheckInLayout({ children }) {
  return <Suspense fallback={null}>{children}</Suspense>;
}
