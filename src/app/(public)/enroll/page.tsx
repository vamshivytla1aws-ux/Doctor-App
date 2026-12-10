import type { Metadata } from "next";
import { Intro } from "@/components/public";
import EnrollmentForm from "./form";

export const metadata: Metadata = { title: "Student and doctor self-enrollment" };

export default function EnrollmentPage() {
  return <div className="wrap inner-page enrollment-page">
    <Intro title="Create your career profile">
      Final-year medical students, interns, recent graduates and practicing doctors can submit their details for medical career opportunities in Telangana.
    </Intro>
    <EnrollmentForm />
  </div>;
}
