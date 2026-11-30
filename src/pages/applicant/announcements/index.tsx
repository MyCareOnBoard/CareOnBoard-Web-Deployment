import { AnnouncementsBoard } from "@/pages/userPanel/announcements"

// Read when the applicant panel counts announcements posted since the last visit.
const SEEN_AT_KEY = "applicant_ann_seen_at"

/** Same board as the field staff user panel, fed from the applicant portal. */
export default function ApplicantAnnouncementsPage() {
  return <AnnouncementsBoard endpoint="/applicantPortal/announcements" seenAtKey={SEEN_AT_KEY} />
}
