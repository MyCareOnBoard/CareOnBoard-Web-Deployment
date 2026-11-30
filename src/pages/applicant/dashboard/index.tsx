import { useNavigate } from "react-router";
import { Plus, FileText, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Routes } from "@/routes/constants";
import { useEffect, useState } from "react";
import { getApplicationStatus, getApplicationStepIndex } from "@/lib/api/job-application";
import { ApplicationStatusType } from "@/lib/api/job-application";
import { cn } from "@/lib/utils";
import {
  applicantCard, applicantIconTint, applicantMuted, applicantPrimaryButton, applicantSecondaryButton,
  applicantSpinner, applicantText, applicantTitle,
} from "@/pages/applicant/applicantStyles";


const applicationStages = [{
  title: "No Applications Submitted yet",
  subtitle: "Application status will be shown here once you submit any application"
},
{
  title: "You have Submitted Profile & Pre-Screening",
  subtitle: "Once they are approved, You can move to stage 2"
},
{
  title: "You have Submitted Documents for Eligibility",
  subtitle: "Once they are approved, You will be conditionally hired"
},
// {
//   title: "You are conditionally Hired! Upload your Documents & Sign Digitally!",
//   subtitle: "Once they are approved, You can move to stage 4"
// },
{
  title: "You are conditionally Hired! Lets' wait for the Agency to review your final documents",
  subtitle: "Once they are approved, You can move to stage 5. You can cover your mandatory training."
},
{
  title: "Congratulations! You are hired officially!",
  subtitle: "Sign digitally & take your employee ID & Email!"
}]

export type ApplicationStage = typeof applicationStages[number];

export default function ApplicantDashboardPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [applicationStage, setApplicationStage] = useState<ApplicationStage>(applicationStages[0]);
  const [applicationStatus, setApplicationStatus] = useState<ApplicationStatusType>("incomplete");
  const [applicationStep, setApplicationStep] = useState(0);
  const [applicationStarted, setApplicationStarted] = useState(false);

  const fetchApplicationStatus = async () => {
    try {
      setLoading(true);
      const response = await getApplicationStatus();

      if (response?.status) {
        const { hasStarted, currentStep, status } = response.status;

        setApplicationStatus(status);
        const stepIndex = getApplicationStepIndex(currentStep);
        setApplicationStep(stepIndex);
        setApplicationStarted(hasStarted);

        if (hasStarted && currentStep !== null) {
          setApplicationStage(applicationStages[stepIndex]);
        }
      }

    } catch (error) {
      console.error("❌ Failed to fetch application status:", error);
      setApplicationStage(applicationStages[0]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApplicationStatus();
  }, []);

  const renderContent = () => {
    if (loading) {
      return (
        <div className="flex min-h-[400px] items-center justify-center">
          <div className="text-center">
            <div className={cn("mb-4 h-12 w-12 border-4", applicantSpinner)}></div>
            <p className={cn("text-sm", applicantMuted)}>Loading application status...</p>
          </div>
        </div>
      );
    }

    const stage = applicationStage ?? applicationStages[0];

    if (!applicationStarted) {
      return (
        <div className="flex flex-col items-center max-w-md text-center">
          <div className={cn("flex items-center justify-center w-20 h-20 mb-6 rounded-full", applicantIconTint)}>
            <FileText className="w-10 h-10" />
          </div>
          <h2 className={cn("mb-3 text-2xl font-semibold", applicantText)}>
            {stage.title}
          </h2>
          <p className={cn("mb-8 text-base leading-relaxed", applicantMuted)}>
            {stage.subtitle}
          </p>
          <Button
            onClick={() => navigate(Routes.applicant.application)}
            className={cn("flex items-center gap-2", applicantSecondaryButton)}
          >
            <Plus size={18} />
           Start New Application
          </Button>
        </div>
      )
    }

    if (applicationStatus === "approved") {
      return (
        <div className="flex flex-col items-center max-w-xl text-center">
          <div className="flex items-center justify-center w-20 h-20 mb-6 rounded-full bg-[#e6f6ed] text-[#16924f] dark:bg-[#20a35c]/15 dark:text-[#7fd6a3]">
            <CheckCircle className="w-10 h-10" />
          </div>
          <h2 className={cn("mb-3 text-2xl font-semibold", applicantText)}>
            Congratulations! You are hired officially!
          </h2>
          <p className={cn("mb-8 text-base leading-relaxed", applicantMuted)}>
            Sign digitally & Take your employee ID & E-mail
          </p>
          <Button
            onClick={() => navigate(Routes.applicant.documents)}
            className={cn("flex items-center gap-2", applicantSecondaryButton)}
          >
            Take me there
          </Button>
        </div>
      );
    }


    return (
      <div className="flex flex-col items-center max-w-md text-center">
        <div className={cn("flex items-center justify-center w-20 h-20 mb-6 rounded-full", applicantIconTint)}>
          <FileText className="w-10 h-10" />
        </div>
        <h2 className={cn("mb-3 text-2xl font-semibold", applicantText)}>
          {stage.title}
        </h2>
        <p className={cn("mb-8 text-base leading-relaxed", applicantMuted)}>
          {stage.subtitle}
        </p>
        <Button
          onClick={() => navigate(Routes.applicant.application)}
          className={cn("flex items-center gap-2", applicantSecondaryButton)}
        >
          <Plus size={18} />
          Track Application
        </Button>
      </div>
    );
  };

  return (
    <div className="flex min-h-[calc(100vh-200px)] flex-col">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className={applicantTitle}>
            Dashboard
          </h1>
          <span className={cn("inline-flex items-center rounded-full px-3 py-1 text-[13px] font-semibold", applicantIconTint)}>
            {applicationStarted ? `Stage ${applicationStep} Submitted` : "Applicant"}
          </span>
        </div>
        <Button
          onClick={() => navigate(Routes.applicant.application)}
          className={cn("flex items-center gap-2", applicantPrimaryButton)}
        >
          <Plus size={18} />
          Start New Application
        </Button>
      </div>

      {/* Content Area */}
      <div className={cn("flex flex-1 items-center justify-center min-h-[500px]", applicantCard)}>
        {renderContent()}
      </div>
    </div>
  );
}
