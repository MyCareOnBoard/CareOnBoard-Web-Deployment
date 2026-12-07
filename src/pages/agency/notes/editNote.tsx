import {Printer, X} from "lucide-react";
import React from "react";
import AgencyCommunityBasedNote from "@/pages/agency/notes/components/commnityBased";
import AgencyActivitiesLogTemplate from "@/pages/agency/notes/components/activitiesLogTemplate";
import AgencyRespiteLog from "@/pages/agency/notes/components/respiteLog";
import AgencySupportedEmploymentIntervention from "@/pages/agency/notes/components/supportedEmploymentIntervention";
import AgencyPersonalCareNote from "@/pages/agency/notes/components/personalCareNote";
import AgencyHhaServiceActivityLog from "@/pages/agency/notes/components/hhaServiceActivityLog";
import {useGetSubmittedNoteDetailsQuery} from "@/pages/agency/notes/api";
import {useNavigate} from "react-router";
import {Routes} from "@/routes/constants";


export default function AgencyEditNote(
  {isOpen, setIsOpen, submissionId, reRoute = true}: {
    isOpen: boolean,
    setIsOpen: React.Dispatch<React.SetStateAction<boolean>>,
    submissionId: string | null,
    reRoute?: boolean
  }
) {
  const {data: submittedNote, isLoading} = useGetSubmittedNoteDetailsQuery(submissionId!, {
    skip: !submissionId
  });
  const navigate = useNavigate();

  const handleCancel = () => {
    if (reRoute) navigate(Routes.agency.notes, {replace: true});
    setIsOpen(false);
  };

  const handlePrint = () => {
    window.print();
  };

  if (!isOpen) return null;

  const renderNoteComponent = () => {
    if (!submittedNote) return null;

    switch (submittedNote.activityType) {
      case 'community-based':
      case 'individual-supports':
        return (
          <AgencyCommunityBasedNote
            submissionId={submissionId}
            isLoading={isLoading}
            submittedNote={submittedNote}
          />
        );
      case 'community-inclusion':
        return (
          <AgencyActivitiesLogTemplate
            title="Community Inclusion Services – Activities Log (:serviceCode)"
            submissionId={submissionId}
            isLoading={isLoading}
            submittedNote={submittedNote}
          />
        );
      case 'day-habilitation':
        return (
          <AgencyActivitiesLogTemplate
            title="Day Habilitation Services – Activities Log (:serviceCode)"
            submissionId={submissionId}
            isLoading={isLoading}
            submittedNote={submittedNote}
          />
        );
      case 'prevocational-training':
        return (
          <AgencyActivitiesLogTemplate
            title="Prevocational Training Services – Activities Log (:serviceCode)"
            submissionId={submissionId}
            isLoading={isLoading}
            submittedNote={submittedNote}
          />
        );
      case 'supported-employment-pre':
        return (
          <AgencyActivitiesLogTemplate
            title="Supported Employment Services – Pre‐Employment – Activities Log (:serviceCode)"
            submissionId={submissionId}
            isLoading={isLoading}
            submittedNote={submittedNote}
          />
        );
      case 'supported-employment-intervention':
        return (
          <AgencySupportedEmploymentIntervention
            submissionId={submissionId}
            isLoading={isLoading}
            submittedNote={submittedNote}
          />
        );
      case 'respite-log':
        return (
          <AgencyRespiteLog
            submissionId={submissionId}
            isLoading={isLoading}
            submittedNote={submittedNote}
          />
        );
      case 'hha-personal-care':
        return (
          <AgencyPersonalCareNote
            submissionId={submissionId}
            isLoading={isLoading}
            submittedNote={submittedNote}
          />
        );
      case 'hha-service-log':
        return (
          <AgencyHhaServiceActivityLog
            submissionId={submissionId}
            isLoading={isLoading}
            submittedNote={submittedNote}
          />
        );
      default:
        return (
          <div className="text-center py-8">
            <p className="text-[#808081]">Unknown note type: {submittedNote.activityType}</p>
          </div>
        );
    }
  };

  return (
    <>
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .print-content, .print-content * {
            visibility: visible;
          }
          .print-content {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
        }
      `}</style>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        onClick={handleCancel}
      >
        <div
          className="relative flex max-h-[90vh] w-full max-w-7xl flex-col rounded-lg bg-white p-6 shadow-2xl animate-fadeIn print:max-h-none print:max-w-none print:rounded-none print:p-0 print:shadow-none print-content"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex space-x-3 items-center justify-end mb-3 shrink-0 print:hidden">
            <button
              onClick={handlePrint}
              className="flex items-center space-x-3 cursor-pointer text-white hover:text-gray-600 transition-colors bg-[#B2B2B3] rounded-full px-4 py-3"
              aria-label="Print"
            >
              <Printer className="w-6 h-6"/>
              <span>Print</span>
            </button>
            <button
              onClick={handleCancel}
              className="flex items-center space-x-3 cursor-pointer text-white hover:text-gray-600 transition-colors bg-[#B2B2B3] rounded-full px-4 py-3"
              aria-label="Close modal"
            >
              <X className="w-6 h-6"/>
              <span>Close</span>
            </button>
          </div>

          {/* Scrollable content area */}
          <div className="flex-1 overflow-y-auto print:overflow-visible">
            {isLoading ? (
              <div className="flex min-h-[400px] items-center justify-center">
                <div className="h-12 w-12 animate-spin rounded-full border-4 border-solid border-[#00b4b8] border-r-transparent" />
              </div>
            ) : (
              renderNoteComponent()
            )}
          </div>
        </div>
      </div>
    </>
  )
}