import AuthForm from "@/components/auth/AuthForm";

export const metadata = { title: "Admin sign in · Campus Nest Booking" };

export default function Page() {
  return <AuthForm role="admin" mode="login" />;
}
