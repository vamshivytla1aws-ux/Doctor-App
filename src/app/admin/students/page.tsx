import EnrollmentDirectory from "@/components/enrollment-directory";

export default function StudentsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  return <EnrollmentDirectory directory="students" searchParams={searchParams}/>;
}
