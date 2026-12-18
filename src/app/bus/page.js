import RequireAuth from "@/components/auth/RequireAuth";
import BusConsole from "@/components/bus/BusConsole";

export const metadata = {
  title: "Trip Console",
  description: "Start or end your AIET bus trip, share live GPS, and call students at each boarding point.",
};

export default function BusPage() {
  return (
    <RequireAuth allow={["bus"]}>
      <BusConsole />
    </RequireAuth>
  );
}
