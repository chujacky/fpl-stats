import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Price changes",
  description:
    "Track Fantasy Premier League player prices and predicted rises, falls, and price-change likelihood.",
};

export default function PriceTrackerLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
