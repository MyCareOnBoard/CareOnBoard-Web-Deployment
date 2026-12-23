/**
 * Toast Hook using Sonner
 * 
 * Wrapper around Sonner toast notifications for consistent API
 */

import { useCallback } from "react";
import { toast as sonnerToast } from 'sonner'
import { IssueAiInsightButton } from "@/components/compliance/IssueAiInsightButton";
import { store } from "@/store/redux/store";

export interface Toast {
  id?: string | number
  title: string
  description?: string
  variant?: 'default' | 'destructive' | 'success' | 'info' | 'warning'
}

const INSIGHT_ALLOWED_ROLES = new Set([
  'agency',
  'agency_staff',
  'admin',
  'super_admin',
]);

function canShowActionErrorInsight(): boolean {
  try {
    const userType = store?.getState?.()?.auth?.user?.userType;
    return typeof userType === 'string' && INSIGHT_ALLOWED_ROLES.has(userType);
  } catch {
    return false;
  }
}

let errorToastSeq = 0;

export function useToast() {
  const toast = useCallback(({ title, description, variant = 'default' }: Omit<Toast, 'id'>) => {
    switch (variant) {
      case 'destructive': {
        const trimmedDescription = typeof description === 'string' ? description.trim() : '';
        const trimmedTitle = typeof title === 'string' ? title.trim() : '';
        const insightMessage = trimmedDescription || trimmedTitle;

        if (canShowActionErrorInsight() && insightMessage) {
          const toastId = `cob-err-${Date.now()}-${++errorToastSeq}`;
          const issue = {
            message: insightMessage,
            label: trimmedDescription && trimmedTitle && trimmedTitle !== trimmedDescription ? trimmedTitle : undefined,
            severity: 'error' as const,
            context: 'action_error' as const,
          };

          let dismissed = false;

          const renderToast = (duration: number) => {
            if (dismissed) return toastId;
            const handleOpenChange = (open: boolean) => {
              if (dismissed) return;
              renderToast(open ? Infinity : 4000);
            };
            const handleNavigate = () => {
              dismissed = true;
              sonnerToast.dismiss(toastId);
            };
            const insightButton = (
              <IssueAiInsightButton
                className="ml-1 inline-flex align-middle"
                issue={issue}
                onOpenChange={handleOpenChange}
                onNavigate={handleNavigate}
              />
            );
            const titleNode = trimmedDescription ? (
              <div className="font-medium">{title}</div>
            ) : (
              <div className="font-medium">
                <span>{title}</span> {insightButton}
              </div>
            );
            const descriptionNode = trimmedDescription ? (
              <span>
                <span>{description}</span> {insightButton}
              </span>
            ) : undefined;

            return sonnerToast.error(titleNode, {
              id: toastId,
              description: descriptionNode,
              duration,
              onDismiss: () => {
                dismissed = true;
              },
              onAutoClose: () => {
                dismissed = true;
              },
            });
          };

          return renderToast(8000);
        }

        return sonnerToast.error(<div className="font-medium">{title}</div>, {
          description: description,
        })
      }
      
      case 'success':
        return sonnerToast.success(<div className="font-medium">{title}</div>, {
          description: description,
        })
      
      case 'info':
        return sonnerToast.info(<div className="font-medium">{title}</div>, {
          description: description,
        })
      
      case 'warning':
        return sonnerToast.warning(<div className="font-medium">{title}</div>, {
          description: description,
        })
      
      case 'default':
      default:
        return sonnerToast(<div className="font-medium">{title}</div>, {
          description: description,
        })
    }
  }, []);

  return {
    toast,
    dismiss: sonnerToast.dismiss,
  }
}

// Re-export sonner for direct usage
export { toast as sonner } from 'sonner'
