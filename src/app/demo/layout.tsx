import type { Metadata } from "next";
import DemoApp from "./_lib/demo-app";

export const metadata: Metadata = {
  title: { absolute: "note-scion demo" },
  description: "Try note-scion in your browser. Pages are saved on this device only.",
};

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return <DemoApp>{children}</DemoApp>;
}
