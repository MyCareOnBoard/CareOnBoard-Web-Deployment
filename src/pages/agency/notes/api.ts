import { complianceAlertsApi } from '@/pages/agency/compliance-alerts/api';
import {createApi} from "@reduxjs/toolkit/query/react";
import {customBaseQuery} from "@/lib/baseQuery";
import {SubmittedNotesResponse, SubmittedNotesQueryParams, SubmittedNoteDetails, GoalAlignmentInput} from "./apiTypes";

export const agencyNotesApi = createApi({
  reducerPath: "agencyNotesApi",
  baseQuery: customBaseQuery,
  tagTypes: ['SubmittedNotes', 'SubmittedNoteDetails'],
  endpoints: (builder) => ({
    getAllSubmittedNotes: builder.query<SubmittedNotesResponse, SubmittedNotesQueryParams>({
      query: (params) => {
        const queryParams = new URLSearchParams();
        
        if (params.agencyId) queryParams.set('agencyId', params.agencyId);
        if (params.page) queryParams.append('page', params.page.toString());
        if (params.limit) queryParams.append('limit', params.limit.toString());
        if (params.activityType) queryParams.append('activityType', params.activityType);
        if (params.clientType) queryParams.append('clientType', params.clientType);
        if (params.search) queryParams.append('search', params.search);
        if (params.timeInterval) queryParams.append('timeInterval', params.timeInterval);
        if (params.status) queryParams.append('status', params.status);
        if (params.startDate) queryParams.set('startDate', params.startDate);
        if (params.endDate) queryParams.set('endDate', params.endDate);
        if (params.ciSessionId) queryParams.set('ciSessionId', params.ciSessionId);
        
        return {
          url: `/employees/submitted-notes?${queryParams.toString()}`,
          method: "GET",
          requiresAuth: true
        };
      },
      providesTags: ['SubmittedNotes']
    }),
    approveSubmittedNotes: builder.mutation<void, {submissionId: string; operationId: string; goalAlignment?: GoalAlignmentInput}>({
      query: ({submissionId, operationId, goalAlignment}) => ({
        data: goalAlignment ? {operationId, goalAlignment} : {operationId},
        url: `/employees/submitted-notes/${submissionId}/approve`,
        method: "POST",
        requiresAuth: true
      }),
      async onQueryStarted(_arg, {dispatch, queryFulfilled}) {
        try { await queryFulfilled; dispatch(complianceAlertsApi.util.invalidateTags(['ShiftNoteCompliance'])); } catch { /* Retain checked status. */ }
      },
      invalidatesTags: (_result,error) => error ? [] : ['SubmittedNotes', 'SubmittedNoteDetails']
    }),
    rejectSubmittedNotes: builder.mutation<void, {submissionId: string; operationId: string; goalAlignment?: GoalAlignmentInput}>({
      query: ({submissionId, operationId, goalAlignment}) => ({
        data: goalAlignment ? {operationId, goalAlignment} : {operationId},
        url: `/employees/submitted-notes/${submissionId}/reject`,
        method: "POST",
        requiresAuth: true
      }),
      async onQueryStarted(_arg, {dispatch, queryFulfilled}) {
        try { await queryFulfilled; dispatch(complianceAlertsApi.util.invalidateTags(['ShiftNoteCompliance'])); } catch { /* Retain checked status. */ }
      },
      invalidatesTags: (_result,error) => error ? [] : ['SubmittedNotes', 'SubmittedNoteDetails']
    }),
    getSubmittedNoteDetails: builder.query<SubmittedNoteDetails, string | {submissionId:string;scopeKey:string}>({
      query: (selection) => ({
        url: `/employees/submitted-notes/${encodeURIComponent(typeof selection === 'string' ? selection : selection.submissionId)}`,
        method: "GET",
        requiresAuth: true
      }),
      providesTags: ['SubmittedNoteDetails']
    }),
    updateSubmittedNote: builder.mutation<any, { submissionId: string, data: any }>({
      query: ({submissionId, data}) => ({
        url: `/employees/submitted-notes/${submissionId}/notes`,
        method: "PUT",
        requiresAuth: true,
        data
      }),
      invalidatesTags: ['SubmittedNoteDetails']
    }),
    updateActivityLog: builder.mutation<any, { submissionId: string, data: any }>({
      query: ({submissionId, data}) => ({
        url: `/employees/submitted-notes/${submissionId}`,
        method: "PATCH",
        requiresAuth: true,
        data
      }),
      invalidatesTags: ['SubmittedNoteDetails']
    }),
  }),
});

export const {
  useGetAllSubmittedNotesQuery,
  useApproveSubmittedNotesMutation,
  useRejectSubmittedNotesMutation,
  useGetSubmittedNoteDetailsQuery,
  useUpdateSubmittedNoteMutation,
  useUpdateActivityLogMutation,
} = agencyNotesApi;
