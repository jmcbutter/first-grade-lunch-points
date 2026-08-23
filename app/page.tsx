import type { Metadata } from "next";
import { LunchStarsBoard } from "./LunchStarsBoard";

export const metadata: Metadata = {
  description:
    "See every classroom's lunchtime stars today and this week.",
};

export default function Home() {
  return <LunchStarsBoard />;
}
