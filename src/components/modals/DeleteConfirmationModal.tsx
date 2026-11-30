import { useEffect, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ButtonLoader } from "@/components/ui/loader"

interface DeleteConfirmationModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  isDeleting?: boolean
  title?: string
  message?: string
  confirmText?: string
  cancelText?: string
  confirmButtonClassName?: string
  instant?: boolean
}

export function DeleteConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  isDeleting = false,
  title = "Delete Account?",
  message = "Are you sure you want to permanently delete your account? This action cannot be undone and all your data will be lost.",
  confirmText = "Delete",
  cancelText = "Cancel",
  confirmButtonClassName = "h-10 flex-1 rounded-[6px] bg-[#b42318] hover:bg-[#9a1d14] text-white dark:bg-[#d93a2f] dark:hover:bg-[#c2322a]",
  instant = false,
}: DeleteConfirmationModalProps) {
  const [confirmReady, setConfirmReady] = useState(false)

  useEffect(() => {
    if (!isOpen) {
      setConfirmReady(false)
      return
    }

    const timer = window.setTimeout(() => setConfirmReady(true), 200)
    return () => window.clearTimeout(timer)
  }, [isOpen])

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#10141a]/30 backdrop-blur-sm"
          initial={instant ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={instant ? { opacity: 1, transition: { duration: 0 } } : { opacity: 0 }}
          onMouseDown={onClose}
        >
          <motion.div
            initial={instant ? false : { scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={instant ? { scale: 1, opacity: 1, transition: { duration: 0 } } : { scale: 0.9, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="w-full max-w-md px-8 py-8 mx-4 text-center bg-white shadow-2xl rounded-[16px] dark:bg-[#1b232b]"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center mb-4">
              <div className="p-3 rounded-full bg-[#fdeae5] dark:bg-[#d53411]/15">
                <AlertTriangle className="text-[#d53411] dark:text-[#f3a08c]" size={32} />
              </div>
            </div>
            <h4 className="mb-2 text-lg font-semibold text-[#10141a] dark:text-[#f4f6f7]">{title}</h4>
            <p className="mb-6 text-sm text-[#5d6b73] dark:text-[#9aa4a8]">{message}</p>
            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={onClose}
                disabled={isDeleting}
                className="h-10 flex-1 rounded-[6px]"
              >
                {cancelText}
              </Button>
              <Button
                onClick={onConfirm}
                disabled={isDeleting || !confirmReady}
                className={confirmButtonClassName}
              >
                {isDeleting ? (
                  <span className="flex items-center justify-center gap-2">
                    <ButtonLoader />
                    Processing...
                  </span>
                ) : (
                  confirmText
                )}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
