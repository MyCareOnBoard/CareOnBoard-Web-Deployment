import {Input} from "@/components/ui/input";
import {useGetDocumentsQuery} from "@/pages/applicant/documents/api";
import {cn} from "@/lib/utils";
import {applicantCard, applicantHeading, applicantLabel, applicantMuted, applicantSpinner, applicantTitle} from "@/pages/applicant/applicantStyles";

export default function DocumentsPage() {
  const {data, isLoading} = useGetDocumentsQuery(undefined);

  const extractFileName = (url: string | null) => {
    if (!url) return "";
    const splittedFileUrl = url ? url.split("/") : []
    return splittedFileUrl[splittedFileUrl.length - 1]
  }

  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).replace(/ /g, ' ')
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className={applicantTitle}>Documents</h1>
      <section className={applicantCard}>
      <p className={applicantHeading}>
        Here are your submitted documents
      </p>
      {isLoading ? (
        <div className="flex min-h-[240px] items-center justify-center">
          <div className="text-center">
            <div className={cn("mb-4 h-12 w-12 border-4", applicantSpinner)}></div>
            <p className={cn("text-sm", applicantMuted)}>Loading documents...</p>
          </div>
        </div>
      ) : (
        <form className={"mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"}>
          {
            Object.entries(data?.documents || {}).map(([key, value]) => (
              <div key={key} className="flex min-w-0 flex-col rounded-[12px] border border-[#e8edef] p-4 dark:border-white/10">
                <p className={cn("mb-2", applicantLabel)}>{value.label}</p>
                <div className={"flex flex-col gap-1.5"}>
                  <div className="relative w-full">
                    <Input
                      type="text"
                      placeholder={extractFileName(value.url?.fileUrl) || "Not submitted"}
                      className="w-full truncate pr-10"
                    />
                    {value.url?.fileUrl && <button
                        type="button"
                        className="cursor-pointer absolute right-3 top-1/2 -translate-y-1/2 rounded text-[#5d6b73] hover:text-[#10141a] focus-visible:outline-2 focus-visible:outline-[#007679] dark:text-[#9aa4a8] dark:hover:text-white"
                        onClick={() => {
                          window.open(value.url?.fileUrl, '_blank', 'noopener,noreferrer')
                        }}
                    >
                        <img src={"/eye.svg"} alt={"view icon"} className="dark:invert"/>
                    </button>}
                  </div>
                  {value.url?.expiryDate && <p className={cn("text-[13px]", applicantMuted)}>Expiry Date ({formatDate(new Date(value.url?.expiryDate))})</p>}
                </div>
              </div>
            ))
          }
        </form>
      )}
      </section>
    </div>
  );
}
