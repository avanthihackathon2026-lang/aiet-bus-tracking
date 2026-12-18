import RequireAuth from "@/components/auth/RequireAuth";
import StudentDashboard from "@/components/student/StudentDashboard";

export const metadata = {
  title: "My Bus",
  description: "See your AIET bus on the live map, get an ETA to your boarding point, and call the driver.",
};

export default function StudentPage() {
  return (
    <RequireAuth allow={["student"]}>
      <StudentDashboard />
    </RequireAuth>
  );
}
