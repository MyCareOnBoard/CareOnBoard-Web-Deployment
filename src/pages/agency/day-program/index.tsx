import { Navigate, useLocation } from "react-router";
import { Routes } from "@/routes/constants";

/** Day program now lives on the Programs page; old links open it on the Day pill. */
export default function DayProgramPage() {
  const params = new URLSearchParams(useLocation().search);
  params.set("program", "day");
  return <Navigate to={`${Routes.agency.communityInclusions}?${params.toString()}`} replace />;
}
