import {useSearchParams} from 'react-router';
import {useAssignmentReviewScope} from '@/hooks/useAssignmentReview';
import {validComplianceId} from '@/pages/agency/compliance-alerts/workspaceScope';
import {lazy, Suspense, useCallback, useEffect, useState} from "react";
import {ChevronRight, GraduationCap, Plus} from "lucide-react";
import AgencyAssignTrainingModal, {SaveTrainingData} from "@/pages/agency/trainings/assignTraining";
const ReviewTrainingsModal = lazy(() => import('./reviewTrainingsModal'));
import {
  type StaffStatusFilter,
  type TrainingReviewQueueCounts,
  type TrainingStaff,
  useGetAgencyTrainingPoliciesQuery,
  useGetTrainingsQuery,
  useSaveTrainingMutation,
} from "@/pages/agency/trainings/trainingApi";
import {useAuth} from "@/utils/auth";
import {toast} from "sonner";
import {useStaffLabels} from "@/hooks/useStaffLabels";
import {useEffectiveAgencyMode} from '@/hooks/useEffectiveAgencyMode';
import {AgencyPageHeader} from '@/components/agency/AgencyShell';
import {
  AgencyFilterSelect,
  AgencyListCard,
  AgencyPerson,
  AgencyPill,
  AgencySearchField,
  AgencySegmented,
  agencyOutlineButton,
  agencyRowLink,
  agencyTd,
  agencyTh,
  agencyTheadRow,
  agencyTr,
} from '@/components/agency/AgencyListKit';
import {cn} from '@/lib/utils';
import TrainingReadinessBanner from './TrainingReadinessBanner';
import ReviewQueueTable from './ReviewQueueTable';
import AgencyTrainingPoliciesSection from './AgencyTrainingPoliciesSection';
import {pageButton} from './evidenceHelpers';

const PAGE_SIZE = 8;

type HubTab = 'staff' | 'queue' | 'rules';

/** "not assigned" → "Not assigned"; other statuses keep their words. */
const statusLabel = (status?: string) => {
  const text = (status || "Not Assigned").trim();
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
};
const isUnassigned = (status?: string) => (status || "Not Assigned").toLowerCase() === "not assigned";

const parseHubTab = (value: string | null): HubTab => {
  if (value === 'queue' || value === 'rules') return value;
  return 'staff';
};

export default function AgencyTrainings() {
  const scopeKey = JSON.stringify([useAssignmentReviewScope(), useEffectiveAgencyMode()]);
  return <AgencyTrainingsView key={scopeKey} scopeKey={scopeKey}/>;
}

function AgencyTrainingsView({scopeKey}: {scopeKey: string}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const employeeId = searchParams.get('employeeId');
  const validSelection = employeeId !== null && validComplianceId(employeeId);
  const activeTab = parseHubTab(searchParams.get('tab'));
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StaffStatusFilter>('all');
  const [isTrainingModalOpen, setIsTrainingModalOpen] = useState<boolean>(false);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState<boolean>(false);
  const [cursor, setCursor] = useState<string>();
  const [cursorHistory, setCursorHistory] = useState<(string | undefined)[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<{
    id: string;
    fullName: string;
    role?: string;
    profilePictureUrl?: string;
  } | null>(null);
  const [queueCounts, setQueueCounts] = useState<TrainingReviewQueueCounts | null>(null);
  const [createRuleTrigger, setCreateRuleTrigger] = useState(0);

  const {labels} = useStaffLabels();
  const staffLabel = labels.noun;
  const staffPlural = labels.nounPlural || `${staffLabel}s`;
  const {user} = useAuth();
  const mode = useEffectiveAgencyMode();
  const [saveTraining, {isLoading}] = useSaveTrainingMutation();
  const {currentData: trainings, isFetching: trainingsLoading, isError: trainingsError} = useGetTrainingsQuery({
    scopeKey,
    agencyId: user?.agencyId!,
    search: searchQuery || undefined,
    statusFilter,
    limit: PAGE_SIZE,
    cursor,
    mode: mode ?? undefined,
  }, {
    skip: !user?.agencyId || activeTab !== 'staff',
    refetchOnMountOrArgChange: true,
  });

  const {currentData: policiesSummary} = useGetAgencyTrainingPoliciesQuery(
    {scopeKey, agencyId: user?.agencyId},
    {skip: !user?.agencyId},
  );

  useEffect(() => { setCursor(undefined); setCursorHistory([]); }, [user?.agencyId, mode]);

  useEffect(() => {
    if (activeTab !== 'queue') {
      setQueueCounts(null);
    }
  }, [activeTab]);

  useEffect(() => {
    if (validSelection) {
      setSelectedEmployee({id: employeeId!, fullName: 'Selected staff member', profilePictureUrl: ''});
      setIsReviewModalOpen(true);
    } else {
      setSelectedEmployee(null);
      setIsReviewModalOpen(false);
    }
  }, [employeeId, validSelection]);

  const handleTabChange = (nextTab: HubTab) => {
    if (activeTab === 'queue' && nextTab !== 'queue') {
      setQueueCounts(null);
    }
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'staff') next.delete('tab');
    else next.set('tab', nextTab);
    setSearchParams(next, {replace: true});
  };

  const closeReview = (open: boolean) => {
    setIsReviewModalOpen(open);
    if (!open && activeTab !== 'queue') {
      setQueueCounts(null);
    }
    if (!open && employeeId !== null) {
      const next = new URLSearchParams(searchParams);
      next.delete('employeeId');
      setSearchParams(next);
    }
  };

  const handleSave = async (data: SaveTrainingData) => {
    if (!user?.agencyId) return;
    try {
      await saveTraining({
        agencyId: user?.agencyId!,
        trainingData: {
          name: data.trainingName,
          timeFrame: data.timeFrame,
          assignedDsp: data.dspId,
          trainingType: data.trainingType,
        },
      }).unwrap();
      setIsTrainingModalOpen(false);
      toast.success(`Training assigned to ${selectedEmployee?.fullName || "the staff member"}.`);
    } catch (error) {
      console.error(error);
      toast.error("The training could not be assigned. Try again.");
    }
  };

  const openAssign = (employee: TrainingStaff) => {
    setSelectedEmployee({
      id: employee.id,
      fullName: employee.fullName,
      profilePictureUrl: employee.profilePictureUrl,
    });
    setIsTrainingModalOpen(true);
  };
  const openReview = (employee: {id: string; fullName: string; role?: string; profilePictureUrl?: string}) => {
    if (activeTab !== 'queue') {
      setQueueCounts(null);
    }
    setSelectedEmployee(employee);
    setIsReviewModalOpen(true);
  };

  const handleFilterMissingHireDate = () => {
    setStatusFilter('missing_hire_date');
    setCursor(undefined);
    setCursorHistory([]);
    if (activeTab !== 'staff') handleTabChange('staff');
  };

  const handleNewAutoAssignRule = () => {
    if (activeTab !== 'rules') handleTabChange('rules');
    setCreateRuleTrigger(count => count + 1);
  };

  const handleCreateTriggerConsumed = useCallback(() => {
    setCreateRuleTrigger(0);
  }, []);

  const items = trainings?.items ?? [];
  const hasPaging = cursorHistory.length > 0 || !!trainings?.nextCursor;
  const pageNumber = cursorHistory.length + 1;

  const totalRulesCount = policiesSummary
    ? (policiesSummary.platformCatalog.requirements.length + policiesSummary.activeRuleCount)
    : undefined;

  return (
    <div className="pb-6">
      {employeeId !== null && !validSelection && (
        <p role="alert" className="mb-4 rounded-[12px] border border-[#f5c2bd] bg-[#fdf3f2] px-4 py-3 text-[14px] text-[#b42318]">
          Invalid staff selection. Open a staff member from the list.
        </p>
      )}

      <AgencyPageHeader
        icon={GraduationCap}
        title="Trainings"
        description={`Required courses for each ${staffLabel}. Assign courses, review submissions, and manage auto-assign rules.`}
        actions={policiesSummary?.canEdit ? (
          <button
            type="button"
            disabled={policiesSummary.ruleCount >= policiesSummary.maxRules}
            onClick={handleNewAutoAssignRule}
            className={agencyOutlineButton}
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            New auto-assign rule
          </button>
        ) : undefined}
      />

      <TrainingReadinessBanner
        scopeKey={scopeKey}
        agencyId={user?.agencyId}
        mode={mode ?? undefined}
        onFilterMissingHireDate={handleFilterMissingHireDate}
      />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <AgencySegmented<HubTab>
          label="Trainings sections"
          value={activeTab}
          onChange={handleTabChange}
          options={[
            {value: 'staff', label: 'Staff overview'},
            {value: 'queue', label: 'Review queue', count: queueCounts?.awaitingReview},
            {value: 'rules', label: 'Auto-assign rules', count: totalRulesCount},
          ]}
        />
        {policiesSummary?.platformCatalog && (
          <AgencyPill tone="teal">
            Policy v{policiesSummary.platformCatalog.version} active
          </AgencyPill>
        )}
      </div>

      {activeTab === 'staff' && (
        <AgencyListCard label="Training log" className="mt-5">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-[14px] text-[#4b535b] dark:text-[#9aa4a8]">Each {staffLabel}&apos;s assigned and automatic courses.</p>
            <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
              <AgencyFilterSelect
                label="Status"
                value={statusFilter}
                onChange={value => {
                  setCursor(undefined);
                  setCursorHistory([]);
                  setStatusFilter(value as StaffStatusFilter);
                }}
                options={[
                  {value: 'all', label: 'All staff'},
                  {value: 'needs_attention', label: 'Needs attention'},
                  {value: 'missing_hire_date', label: 'Missing hire date'},
                ]}
              />
              <AgencySearchField
                label={`Search ${staffPlural}`}
                placeholder={`Search ${staffLabel}`}
                value={searchQuery}
                onChange={(value) => { setCursor(undefined); setCursorHistory([]); setSearchQuery(value); }}
                className="w-full sm:w-[240px]"
              />
            </div>
          </div>

          {trainingsLoading ? (
            <div role="status" aria-label="Loading trainings" className="space-y-px border-t border-[#eceef0] dark:border-white/10">
              <span className="sr-only">Loading trainings...</span>
              {Array.from({length: PAGE_SIZE}, (_, index) => <div key={index} aria-hidden="true" className="h-[62px] animate-pulse bg-[#f8f9fa] dark:bg-white/5" />)}
            </div>
          ) : trainingsError ? (
            <div className="border-t border-[#eceef0] px-6 py-14 text-center dark:border-white/10">
              <p className="text-[16px] font-medium text-[#10141a] dark:text-[#f4f6f7]">Unable to load trainings</p>
              <p className="mt-1 text-[14px] text-[#4b535b] dark:text-[#9aa4a8]">Refresh the page to try again.</p>
            </div>
          ) : items.length === 0 ? (
            trainings?.nextCursor ? null : (
              <div className="border-t border-[#eceef0] px-6 py-14 text-center dark:border-white/10">
                <p className="text-[16px] font-medium text-[#10141a] dark:text-[#f4f6f7]">
                  {searchQuery || statusFilter !== 'all' ? `No ${staffLabel} matches` : `No ${staffPlural} yet`}
                </p>
                <p className="mt-1 text-[14px] text-[#4b535b] dark:text-[#9aa4a8]">
                  {searchQuery || statusFilter !== 'all'
                    ? "Try adjusting your search or status filter."
                    : `Add a ${staffLabel} to assign their trainings.`}
                </p>
              </div>
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead>
                  <tr className={agencyTheadRow}>
                    <th scope="col" className={agencyTh}>{staffLabel}</th>
                    <th scope="col" className={agencyTh}>Status</th>
                    <th scope="col" className={agencyTh}>Trainings</th>
                    <th scope="col" className={agencyTh}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className={agencyTr}>
                      <td className={agencyTd}><AgencyPerson name={item.fullName} imageUrl={item.profilePictureUrl || null} /></td>
                      <td className={agencyTd}>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AgencyPill tone={isUnassigned(item.status) ? "grey" : "green"}>{statusLabel(item.status)}</AgencyPill>
                          {(item.awaitingReviewCount ?? 0) > 0 && (
                            <AgencyPill tone="amber">Awaiting review ({item.awaitingReviewCount})</AgencyPill>
                          )}
                          {(item.overdueCount ?? 0) > 0 && (
                            <AgencyPill tone="red">Overdue ({item.overdueCount})</AgencyPill>
                          )}
                          {(item.expiredCount ?? 0) > 0 && (
                            <AgencyPill tone="red">Expired ({item.expiredCount})</AgencyPill>
                          )}
                          {item.missingHireDate && (
                            <AgencyPill tone="amber">Missing hire date</AgencyPill>
                          )}
                        </div>
                      </td>
                      <td className={agencyTd}>
                        <span className="block">{item.assignedCount} assigned</span>
                        {(item.requiredCount ?? 0) > 0 && (
                          <span className="mt-0.5 block text-[12px] text-[#6b737a] dark:text-[#9aa4a8]">
                            {item.requiredCount} automatic requirements
                            {typeof item.completedCount === 'number' ? ` · ${item.completedCount} completed` : ''}
                          </span>
                        )}
                      </td>
                      <td className={cn(agencyTd, "whitespace-nowrap text-right")}>
                        <div className="flex items-center justify-end gap-4">
                          <button type="button" onClick={() => openReview(item)} className={agencyRowLink}>
                            Review trainings<ChevronRight aria-hidden="true" className="h-4 w-4 no-underline" />
                          </button>
                          <button type="button" onClick={() => openAssign(item)} className={cn(agencyOutlineButton, "h-9 px-3")}>
                            <Plus aria-hidden="true" className="h-4 w-4" />Assign
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!trainingsLoading && !trainingsError && (items.length > 0 || hasPaging) && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eceef0] px-4 py-3 text-[13px] text-[#4b535b] dark:border-white/10 dark:text-[#9aa4a8]">
              <span>{items.length ? `Showing ${items.length} ${items.length === 1 ? staffLabel : staffPlural}${hasPaging ? ` · page ${pageNumber}` : ""}` : "No more results on this page"}</span>
              {hasPaging && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous results"
                    className={pageButton}
                    onClick={() => { const previous = cursorHistory.at(-1); setCursorHistory(list => list.slice(0, -1)); setCursor(previous); }}
                    disabled={cursorHistory.length === 0}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    aria-label={items.length ? 'Next results' : 'Load more results'}
                    className={pageButton}
                    onClick={() => { setCursorHistory(list => [...list, cursor]); setCursor(trainings?.nextCursor ?? undefined); }}
                    disabled={!trainings?.nextCursor}
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </AgencyListCard>
      )}

      {activeTab === 'queue' && (
        <ReviewQueueTable
          scopeKey={scopeKey}
          agencyId={user?.agencyId}
          mode={mode ?? undefined}
          onReviewEmployee={openReview}
          onCountsChange={setQueueCounts}
        />
      )}

      {activeTab === 'rules' && (
        <AgencyTrainingPoliciesSection
          scopeKey={scopeKey}
          agencyId={user?.agencyId}
          createTrigger={createRuleTrigger}
          onCreateTriggerConsumed={handleCreateTriggerConsumed}
        />
      )}

      <AgencyAssignTrainingModal
        open={isTrainingModalOpen}
        onOpenChange={setIsTrainingModalOpen}
        mode={"create"}
        initialData={{
          dsp: selectedEmployee?.fullName || "",
          trainingType: "",
          trainingName: "",
          timeFrame: "",
          dspId: selectedEmployee?.id || "",
        }}
        onSave={handleSave}
        isLoading={isLoading}
      />
      {isReviewModalOpen && <Suspense fallback={<p role="status">Loading training review…</p>}><ReviewTrainingsModal
        open={isReviewModalOpen}
        onOpenChange={closeReview}
        scopeKey={scopeKey}
        employee={selectedEmployee ? {
          id: selectedEmployee.id,
          fullName: selectedEmployee.fullName,
          role: selectedEmployee.role || (validSelection ? 'Staff' : staffLabel),
          profilePictureUrl: selectedEmployee.profilePictureUrl,
        } : null}
        mode={validSelection ? undefined : mode ?? undefined}
        onApprovalChange={(trainingId, approved) => {
          console.log(`Training ${trainingId} approval changed to ${approved}`);
        }}
      />
      </Suspense>}
    </div>
  );
}
