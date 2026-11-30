import AuthForm from "@/components/auth/AuthForm";

export const metadata = { title: "Teacher sign up · Campus Nest Booking" };

export default function Page() {
  return <AuthForm role="teacher" mode="register" />;
}
