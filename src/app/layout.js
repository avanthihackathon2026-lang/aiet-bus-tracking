import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "@/styles/globals.css";
import { AuthProvider } from "@/components/providers/AuthProvider";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata = {
  title: {
    default: "AIET Bus Tracking — Live college bus tracking",
    template: "%s · AIET Bus Tracking",
  },
  description:
    "Live GPS tracking for Avanthi Institute of Engineering and Technology, Tagarapuvalasa (AIET) college buses in Visakhapatnam. Students see their bus on the map with a live ETA to their boarding stop.",
  applicationName: "AIET Bus Tracking",
  keywords: ["AIET", "Bus Tracking", "Avanthi Institute", "Tagarapuvalasa", "Visakhapatnam", "College Bus", "Live ETA"],
  icons: {
    icon: "/icon.svg",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b1b3a",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${jakarta.variable} ${jetbrains.variable}`}>
      <body>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
