import type { Metadata } from "next";
import { TeacherDashboard } from "./TeacherDashboard";

export const metadata: Metadata = {
  title: "Teacher corner",
  description: "Award and undo lunchtime stars by classroom.",
};

export default function TeacherPage() {
  return <TeacherDashboard />;
}
