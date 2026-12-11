import type { ReactNode } from "react";

export const metadata = {
  title: "RoofCore CRM",
  description: "Roofing operations and building management",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "Inter, system-ui, sans-serif", background: "#f4f6f8", color: "#17212b" }}>
        {children}
      </body>
    </html>
  );
}
