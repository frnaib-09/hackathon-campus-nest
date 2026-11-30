// TESTING ONLY: built-in accounts created by backend/database/seeders/DatabaseSeeder.php.
// They are shown on the login pages so anyone testing can sign in. Remove this file's usage
// (components/auth/AuthForm.jsx → <DemoAccount />) and change the seeder passwords before going live.
export const DEMO_ACCOUNTS = {
  admin: { email: "admin@campusnest.test", password: "Admin@1234" },
  teacher: { email: "teacher@campusnest.test", password: "Teacher@1234" },
  student: { email: "student@campusnest.test", password: "Student@1234" },
};
