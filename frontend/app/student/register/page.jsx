import AuthForm from "@/components/auth/AuthForm";

export const metadata = { title: "Student sign up · Campus Nest Booking" };

export default function Page() {
  return <AuthForm role="student" mode="register" />;
}
