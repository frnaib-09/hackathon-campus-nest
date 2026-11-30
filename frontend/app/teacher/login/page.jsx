import AuthForm from "@/components/auth/AuthForm";

export const metadata = { title: "Teacher sign in · Campus Nest Booking" };

export default function Page() {
  return <AuthForm role="teacher" mode="login" />;
}
