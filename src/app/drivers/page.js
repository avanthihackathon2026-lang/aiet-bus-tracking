import RequireAuth from "@/components/auth/RequireAuth";
import DriverCrudPanel from "@/components/drivers/DriverCrudPanel";

export const metadata = {
  title: "Drivers",
  description:
    "Manage AIET bus driver contacts and keep every bus fixed to the right driver.",
};

export default function DriversPage() {
  return (
    <RequireAuth allow={["bus", "admin"]}>
      <DriverCrudPanel />
    </RequireAuth>
  );
}
