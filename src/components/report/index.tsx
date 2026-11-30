import React, {useState} from "react";
import {ChartGantt} from "lucide-react";
import {AgencyPageHeader} from "@/components/agency/AgencyShell";
import {Label} from "@/components/ui/label";
import {cn} from "@/lib/utils";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import {Button} from "@/components/ui/button";
import {useAuth} from "@/utils/auth";
import {UserType} from "@/utils/auth/types";
import {useNavigate} from "react-router";
import {Routes} from "@/routes/constants";
import CustomDatePicker from "@/components/ui/datePicker";
import { NOTE_TYPES } from "@/lib/notes/noteTypes";


interface GenerateReportFormProps {
  reportType: string;
  noteType: string;
  status: string;
  startDate: string;
  endDate: string;
  isLifetime: boolean;
}

export default function GenerateReport() {
  const [formData, setFormData] = useState<GenerateReportFormProps>({
    reportType: "",
    noteType: "",
    status: "all",
    startDate: "",
    endDate: "",
    isLifetime: false
  });
  const {user} = useAuth();
  const navigate = useNavigate();

  const handleChange = (
    name: string,
    value: string | boolean
  ) => {
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }))
  };

  const statusTypes = [
    {id: "all", label: "All"},
    {id: "active", label: "Active"},
    {id: "inactive", label: "Inactive"},
  ];

  const shiftsTypes = [
    {id: "all", label: "All"},
    {id: "ongoing", label: "Ongoing"},
    {id: "scheduled", label: "Scheduled"},
    {id: "finished", label: "Finished"},
  ];

  const notesFilters = [
    {id: "all", label: "All"},
  ];

  const mileageFilters = [
    {id: "all", label: "All"},
    {id: "scheduled", label: "Scheduled"},
    {id: "in_progress", label: "In Progress"},
    {id: "completed", label: "Completed"},
    {id: "cancelled", label: "Cancelled"},
  ];

  const expenseFilters = [
    {id: "all", label: "All"},
    {id: "pending", label: "Pending"},
    {id: "approved", label: "Approved"},
    {id: "rejected", label: "Rejected"},
  ];

  const billingFilters = [
    {id: "all", label: "All"},
    {id: "pending", label: "Pending"},
    {id: "approved", label: "Approved"},
    {id: "paid", label: "Paid"},
  ];

  const incidentFilters = [
    {id: "all", label: "All"},
    {id: "submitted", label: "Under Review"},
    {id: "resolved", label: "Resolved"},
    {id: "not_resolved", label: "Not Resolved"},
  ];

  const communityInclusionFilters = [
    {id: "all", label: "All"},
  ];

  const notesTypes = NOTE_TYPES.map(({ id, title }) => ({ id, title }));

  const filters: Record<string, any> = {
    "clients": statusTypes,
    "dsp": statusTypes,
    "shifts": shiftsTypes,
    "notes": notesFilters,
    "mileage": mileageFilters,
    "expense": expenseFilters,
    "billing": billingFilters,
    "incidents": incidentFilters,
    "community_inclusions": communityInclusionFilters,
  }

  const reportFilterTypes = formData.reportType ? filters[formData.reportType as keyof typeof filters] : [];

  const userRoutesPrefix: Record<string, string> = {
    [UserType.SUPER_ADMIN]: "superAdmin",
    [UserType.AGENCY]: "agency",
  }

  const handleGenerateReport = () => {
    const userRoutes: any = Routes[userRoutesPrefix[user?.userType as UserType] as keyof typeof Routes];

    const reportFilters = {
      status: formData.status,
      noteType: formData.noteType,
      startDate: formData.startDate,
      endDate: formData.endDate,
      isLifetime: formData.isLifetime
    };

    sessionStorage.setItem('reportFilters', JSON.stringify(reportFilters));

    navigate(userRoutes.reports[formData.reportType], {
      state: reportFilters
    });
  };

  return (
    <div className="min-h-[calc(100vh-200px)] space-y-6 pb-6">
      <AgencyPageHeader
        icon={ChartGantt}
        title="Reports"
        description="Choose a report and a time period to generate it."
      />
      <div className="rounded-[16px] border border-[#e4e7ea] bg-white p-5 dark:border-white/10 dark:bg-[#1b232b]">
        <h2 className="text-[18px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Generate report</h2>
        <div className={"mt-4 space-y-8"}>
          <div className={"max-w-[70%] flex items-center gap-3"}>
            <div className={"w-[50%]"}>
              <Label htmlFor="reportType" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                Select Report
              </Label>
              <Select
                value={formData.reportType}
                onValueChange={(value) => handleChange("reportType", value)}
              >
                <SelectTrigger
                  className={cn("w-full")}
                >
                  <SelectValue placeholder="Select role"/>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={"clients"}>Clients</SelectItem>
                  <SelectItem value={"dsp"}>DSPs</SelectItem>
                  <SelectItem value={"shifts"}>Shifts</SelectItem>
                  <SelectItem value={"notes"}>Notes</SelectItem>
                  <SelectItem value={"mileage"}>Mileage</SelectItem>
                  <SelectItem value={"expense"}>Expenses</SelectItem>
                  <SelectItem value={"billing"}>Billing</SelectItem>
                  <SelectItem value={"incidents"}>Incidents</SelectItem>
                  <SelectItem value={"community_inclusions"}>Community Inclusions</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {formData.reportType === "notes" && <div className={"w-[50%]"}>
                <Label htmlFor="reportType" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                    Select Note
                </Label>
                <Select
                    value={formData.noteType}
                    onValueChange={(value) => handleChange("noteType", value)}
                >
                    <SelectTrigger
                        className={cn("w-full")}
                    >
                        <SelectValue placeholder="Select note"/>
                    </SelectTrigger>
                    <SelectContent>
                      {notesTypes.map((noteType) =>
                        <SelectItem value={noteType.id}>{noteType.title}</SelectItem>
                      )}
                    </SelectContent>
                </Select>
            </div>}
            <div>
              <div className="flex items-center gap-3 mt-8">
                {reportFilterTypes.map((reportType: { id: string, label: string }) => (
                  <button
                    key={reportType.id}
                    type="button"
                    onClick={() => handleChange("status", reportType.id)}
                    className={`h-10 cursor-pointer rounded-[10px] px-5 text-[14px] font-medium transition-colors ${
                      reportType.id === formData.status
                        ? "bg-[#003839] dark:bg-[#0f7e7d] text-white"
                        : "bg-transparent border border-[#dcdfe2] dark:border-white/15 text-[#10141a] dark:text-[#f4f6f7] hover:bg-[#e4e7ea] dark:hover:bg-white/10"
                    }`}
                  >
                    {reportType.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className={"max-w-[70%]"}>
            <h3 className="mb-4 text-[15px] font-semibold text-[#10141a] dark:text-[#f4f6f7]">Time period</h3>
            <div className={"flex items-center gap-3"}>
              <div>
                <Label htmlFor="reportType" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                  From
                </Label>
                <CustomDatePicker
                  date={formData.startDate ? new Date(formData.startDate) : null}
                  placeholder={"Select date"}
                  setDate={(e) => handleChange("startDate", e?.toISOString()?.slice(0, 10) ?? "")}
                  className={cn(
                    "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                  )}
                />
              </div>
              <div>
                <Label htmlFor="reportType" className="mb-2 text-[14px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                  To
                </Label>
                <CustomDatePicker
                  date={formData.endDate ? new Date(formData.endDate) : null}
                  placeholder={"Select date"}
                  setDate={(e) => handleChange("endDate", e?.toISOString()?.slice(0, 10) ?? "")}
                  className={cn(
                    "h-[44px] rounded-[10px] border-[#dcdfe2] dark:border-white/15 focus:border-[#007679] dark:focus:border-[#7fd3d3] focus:ring-[#007679]",
                  )}
                />
              </div>
              <div className={"mt-7"}>
                <Button
                  onClick={() => handleChange("isLifetime", !formData.isLifetime)}
                  className={cn(
                    "h-10 rounded-[10px] px-5 text-[14px] hover:text-white hover:border-[#007679] dark:hover:border-[#7fd3d3] font-medium transition-colors bg-transparent border border-[#dcdfe2] dark:border-white/15 text-[#10141a] dark:text-[#f4f6f7]",
                    formData.isLifetime && "bg-[#003839] dark:bg-[#0f7e7d] text-white border-none"
                  )}
                >
                  Lifetime
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div>
        <Button
          onClick={handleGenerateReport}
          disabled={!formData.reportType}
          className={"h-10 rounded-[10px] px-6 text-[14px] font-semibold transition-colors bg-[#003839] text-white hover:bg-[#0b4c4d] dark:bg-[#0f7e7d] dark:hover:bg-[#13908f]"}
        >
          Generate
        </Button>
      </div>

    </div>
  )
}