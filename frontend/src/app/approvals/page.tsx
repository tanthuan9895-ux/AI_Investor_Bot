import { redirect } from "next/navigation";

/** "Chờ duyệt" is now a tab of Tín hiệu; keep the old address working. */
export default function ApprovalsPage() {
  redirect("/signals?tab=pending");
}
