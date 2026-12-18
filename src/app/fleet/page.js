import RequireAuth from "@/components/auth/RequireAuth";
import FleetMap from "@/components/fleet/FleetMap";

export const metadata = {
  title: "Fleet Map",
  description:
    "See every AIET bus on one live map — live positions, fixed routes, drivers and boarding points.",
};

export default function FleetPage() {
  return (
    <RequireAuth allow={["bus", "student", "admin"]}>
      <FleetMap />
    </RequireAuth>
  );
}
