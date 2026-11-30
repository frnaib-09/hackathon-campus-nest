import AuthForm from "@/components/auth/AuthForm";

export const metadata = { title: "Student sign in · Campus Nest Booking" };

export default function Page() {
  return <AuthForm role="student" mode="login" />;
}
