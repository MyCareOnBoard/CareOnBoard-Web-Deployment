import React, { useState, useRef, useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { FileUpload } from "@/components/ui/file-upload";
import { cn } from "@/lib/utils";
import { useSignDocumentMutation } from "@/pages/applicant/application/api";

const INK_ALPHA_THRESHOLD = 10;

/** True if the canvas has any non-transparent pixels (i.e. the user actually drew). */
function canvasHasInk(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext("2d");
  if (!context) return false;
  try {
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > INK_ALPHA_THRESHOLD) return true;
    }
  } catch {
    return false;
  }
  return false;
}

type SignaturePayload = {
  signatureType: string;
  signatureData: string;
};

interface DigitalSignatureModalProps {
  isOpen: boolean;
  setIsOpen: (value: boolean) => void;
  proceed?: () => void | Promise<void>;
  useCase?: string;
  onSave?: (signatureData: SignaturePayload) => void;
  skipBackend?: boolean;
  mode?: 'create' | 'view';
  existingSignature?: SignaturePayload | null;
  nested?: boolean;
  portalClassName?: string;
  disclaimer?: string;
}

const DigitalSignatureModal = ({
  isOpen,
  setIsOpen,
  proceed,
  useCase = "general",
  onSave,
  skipBackend = false,
  mode = 'create',
  existingSignature,
  nested = false,
  portalClassName,
  disclaimer,
}: DigitalSignatureModalProps) => {
  const [activeTab, setActiveTab] = useState('type');
  const [typedSignature, setTypedSignature] = useState('');
  const [isDrawing, setIsDrawing] = useState(false);
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);
  // Signature POST rejects duplicates; retry only the next step after it succeeds.
  const savedSignatureRef = useRef<SignaturePayload | null>(null);
  const onSaveDoneRef = useRef(false);

  const [signDocument] = useSignDocumentMutation();

  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      savedSignatureRef.current = null;
      onSaveDoneRef.current = false;
    }
  }, [isOpen]);

  // Treat the hand-rolled portal as a real dialog: move focus in on open, trap
  // Tab within it, close on Escape, and restore focus to the opener on close.
  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;
    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    dialog?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setIsOpen(false);
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
      previouslyFocusedRef.current?.focus?.();
    };
  }, [isOpen, setIsOpen]);

  // Initialize canvas for drawing
  useEffect(() => {
    if (activeTab === 'draw' && canvasRef.current) {
      const canvas = canvasRef.current;
      canvas.width = canvas.offsetWidth * 2;
      canvas.height = canvas.offsetHeight * 2;
      canvas.style.width = `${canvas.offsetWidth}px`;
      canvas.style.height = `${canvas.offsetHeight}px`;

      const context = canvas.getContext('2d');
      if (!context) return;
      context.scale(2, 2);
      context.lineCap = 'round';
      context.strokeStyle = '#000';
      context.lineWidth = 2;
      contextRef.current = context;
    }
  }, [activeTab]);

  const startDrawing = (
    { nativeEvent }: { nativeEvent: MouseEvent }
  ) => {
    const { offsetX, offsetY } = nativeEvent
    if (contextRef.current) {
      contextRef.current.beginPath();
      contextRef.current.moveTo(offsetX, offsetY);
    }
    setIsDrawing(true);
  };

  const draw = (
    { nativeEvent }: { nativeEvent: MouseEvent }
  ) => {
    if (!isDrawing) return;
    const { offsetX, offsetY } = nativeEvent;
    if (!contextRef.current) return;
    contextRef.current.lineTo(offsetX, offsetY);
    contextRef.current.stroke();
  };

  const stopDrawing = () => {
    if (!contextRef.current) return;
    contextRef.current.closePath();
    setIsDrawing(false);
  };

  const getTouchPos = (canvas: HTMLCanvasElement, touch: React.Touch) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top
    };
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!canvasRef.current || !contextRef.current) return;
    const touch = e.touches[0];
    const pos = getTouchPos(canvasRef.current, touch);
    contextRef.current.beginPath();
    contextRef.current.moveTo(pos.x, pos.y);
    setIsDrawing(true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!isDrawing || !canvasRef.current || !contextRef.current) return;
    const touch = e.touches[0];
    const pos = getTouchPos(canvasRef.current, touch);
    contextRef.current.lineTo(pos.x, pos.y);
    contextRef.current.stroke();
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!contextRef.current) return;
    contextRef.current.closePath();
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const file = e.target.files[0];
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (event: ProgressEvent<FileReader>) => {
        if (event.target?.result) {
          setUploadedImage(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleNext = async () => {
    if (isSaving) return;
    let signatureData: SignaturePayload | null = null;

    if (activeTab === 'type' && typedSignature.trim()) {
      signatureData = { signatureType: 'type', signatureData: typedSignature.trim() };
    } else if (activeTab === 'draw' && canvasRef.current && canvasHasInk(canvasRef.current)) {
      signatureData = { signatureType: 'draw', signatureData: canvasRef.current.toDataURL() };
    } else if (activeTab === 'upload' && uploadedImage) {
      signatureData = { signatureType: 'upload', signatureData: uploadedImage };
    }

    if (signatureData || savedSignatureRef.current) {
      let signatureSaved = false;
      setIsSaving(true);
      try {
        const payload = savedSignatureRef.current ?? signatureData!;
        if (!savedSignatureRef.current) {
          if (!skipBackend) {
            await signDocument({
              context: useCase,
              data: payload
            }).unwrap();
          }
          savedSignatureRef.current = payload;
        }
        signatureSaved = true;

        if (!onSaveDoneRef.current) {
          onSave?.(payload);
          onSaveDoneRef.current = true;
        }
        await proceed?.();
        setIsOpen(false);
      } catch (error) {
        console.error(signatureSaved ? 'Failed to proceed after signature:' : 'Failed to save signature:', error);
        alert(signatureSaved
          ? 'Signature saved, but the next step could not be completed. Please try again.'
          : 'Failed to save signature. Please try again.');
      } finally {
        setIsSaving(false);
      }
    } else {
      alert('Please provide a signature before proceeding.');
    }
  };

  const handleCancel = () => {
    setIsOpen(false);
  };

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      data-signature-modal
      className={cn(
        "fixed inset-0 z-40 flex items-center justify-center p-4",
        "bg-[#10141a]/30 backdrop-blur-sm pointer-events-auto",
        nested && "z-[100]",
        portalClassName
      )}
      onClick={() => setIsOpen(false)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative w-full max-w-2xl animate-fadeIn rounded-[16px] bg-white p-6 text-[#10141a] shadow-2xl focus:outline-none dark:bg-[#1b232b] dark:text-[#f4f6f7]"
        onClick={(event) => event.stopPropagation()}
      >
          {/* Header */}
          <div className="flex items-center justify-between mb-3">
            <h2 id={titleId} className="text-lg font-semibold text-[#10141a] dark:text-[#f4f6f7]">Digital Signature</h2>
            <button
              onClick={handleCancel}
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-full text-[#5d6b73] transition-colors hover:bg-[#f3f5f6] hover:text-[#10141a] focus-visible:outline-2 focus-visible:outline-[#007679] dark:text-[#9aa4a8] dark:hover:bg-white/5 dark:hover:text-white"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* View Mode */}
          {mode === 'view' && existingSignature && (
            <>
              <div className="p-6">
                <div className="bg-[#f3f5f6] rounded-[12px] p-6 min-h-[240px] dark:bg-white/5 flex items-center justify-center">
                  {existingSignature.signatureType === 'type' ? (
                    <div className="w-full text-center">
                      <p
                        className="text-4xl py-4"
                        style={{ fontFamily: 'Brush Script MT, cursive' }}
                      >
                        {existingSignature.signatureData}
                      </p>
                    </div>
                  ) : (
                    <div className="w-full flex justify-center">
                      <img
                        src={existingSignature.signatureData}
                        alt="Signature"
                        className="max-h-48 object-contain"
                      />
                    </div>
                  )}
                </div>
                <p className="text-xs text-[#5d6b73] mt-4 text-center dark:text-[#9aa4a8]">
                  Signature type: {existingSignature.signatureType === 'type' ? 'Typed' : existingSignature.signatureType === 'draw' ? 'Drawn' : 'Uploaded'}
                </p>
              </div>
              <div className="flex items-center justify-center p-3">
                <Button
                  onClick={handleCancel}
                  className="h-10 rounded-[6px] bg-[#003839] px-5 text-[14px] font-semibold text-white hover:bg-[#00494a] dark:bg-[#00a3a7] dark:text-[#06292a] dark:hover:bg-[#19b5b8]"
                >
                  Close
                </Button>
              </div>
            </>
          )}

          {/* Create Mode */}
          {mode === 'create' && (
            <>
              {/* Tabs */}
              <div className="flex border-b border-b-[#e3e8ea] dark:border-b-white/10">
                <button
                  onClick={() => setActiveTab('type')}
                  className={`cursor-pointer px-6 py-3 text-[14px] font-semibold transition-colors relative ${activeTab === 'type'
                    ? 'text-[#007679] border-b-2 border-[#007679] dark:text-[#7fe0e2] dark:border-[#7fe0e2]'
                    : 'text-[#5d6b73] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-white'
                    }`}
                >
                  Type
                </button>
                <button
                  onClick={() => setActiveTab('draw')}
                  className={`cursor-pointer px-6 py-3 text-[14px] font-semibold transition-colors relative ${activeTab === 'draw'
                    ? 'text-[#007679] border-b-2 border-[#007679] dark:text-[#7fe0e2] dark:border-[#7fe0e2]'
                    : 'text-[#5d6b73] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-white'
                    }`}
                >
                  Draw
                </button>
                <button
                  onClick={() => setActiveTab('upload')}
                  className={`cursor-pointer px-6 py-3 text-[14px] font-semibold transition-colors relative ${activeTab === 'upload'
                    ? 'text-[#007679] border-b-2 border-[#007679] dark:text-[#7fe0e2] dark:border-[#7fe0e2]'
                    : 'text-[#5d6b73] hover:text-[#10141a] dark:text-[#9aa4a8] dark:hover:text-white'
                    }`}
                >
                  Upload
                </button>
              </div>

              {/* Content Area */}
              <div className="p-6">
                <div className="bg-[#f3f5f6] rounded-[12px] p-6 min-h-[240px] dark:bg-white/5 flex items-center justify-center">
                  {/* Type Tab */}
                  {activeTab === 'type' && (
                    <div className="w-full">
                      <input
                        type="text"
                        value={typedSignature}
                        onChange={(e) => setTypedSignature(e.target.value)}
                        placeholder="Type your signature here"
                        className="w-full text-center text-3xl font-signature border-b-2 border-[#cfd8dc] bg-transparent focus:border-[#007679] outline-none py-4 dark:border-white/20 dark:focus:border-[#7fe0e2]"
                        style={{ fontFamily: 'Brush Script MT, cursive' }}
                      />
                    </div>
                  )}

                  {/* Draw Tab */}
                  {activeTab === 'draw' && (
                    <div className="w-full relative">
                      <canvas
                        ref={canvasRef}
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                        className="w-full h-48 bg-white border-2 border-dashed border-[#cfd8dc] rounded-[8px] cursor-crosshair"
                      />
                      <button
                        onClick={clearCanvas}
                        className="absolute top-2 right-2 cursor-pointer rounded-[6px] border border-[#e3e8ea] bg-white px-3 py-1 text-xs font-semibold text-[#10141a] hover:bg-[#f3f5f6] dark:border-white/10 dark:bg-[#1b232b] dark:text-[#f4f6f7] dark:hover:bg-white/5"
                      >
                        Clear
                      </button>
                      <p className="text-center text-sm text-[#5d6b73] mt-3 dark:text-[#9aa4a8]">
                        Draw your signature above
                      </p>
                    </div>
                  )}

                  {/* Upload Tab */}
                  {activeTab === 'upload' && (
                    <div className="w-full">
                      {!uploadedImage ? (
                        <FileUpload
                          name={"signature"}
                          className="h-[90px] w-full max-w-[100vw]"
                          label={"Upload your signature"}
                          accept=".jpeg, .png, .jpg"
                          onChange={handleFileUpload}
                        />
                      ) : (
                        <div className="relative">
                          <img
                            src={uploadedImage}
                            alt="Uploaded signature"
                            className="max-h-48 mx-auto"
                          />
                          <button
                            onClick={() => setUploadedImage(null)}
                            className="absolute top-2 right-2 cursor-pointer rounded-[6px] border border-[#e3e8ea] bg-white px-3 py-1 text-xs font-semibold text-[#10141a] hover:bg-[#f3f5f6] dark:border-white/10 dark:bg-[#1b232b] dark:text-[#f4f6f7] dark:hover:bg-white/5"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Disclaimer */}
                <p className="text-xs text-[#5d6b73] mt-4 leading-relaxed dark:text-[#9aa4a8]">
                  {disclaimer ?? 'By signing this document with an electronic signature, I agree that such signature will be as valid as handwritten signatures to the extent allowed by local law.'}
                </p>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between space-x-3 p-3">
                <Button
                  onClick={handleCancel}
                  className="h-10 rounded-[6px] border border-[#e3e8ea] bg-white px-5 text-[14px] font-semibold text-[#10141a] hover:bg-[#f3f5f6] dark:border-white/10 dark:bg-transparent dark:text-[#f4f6f7] dark:hover:bg-white/5"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleNext}
                  disabled={isSaving}
                  className="h-10 rounded-[6px] bg-[#003839] px-5 text-[14px] font-semibold text-white hover:bg-[#00494a] dark:bg-[#00a3a7] dark:text-[#06292a] dark:hover:bg-[#19b5b8]"
                >
                  {isSaving ? 'Saving...' : 'Next'}
                </Button>
              </div>
            </>
          )}
      </div>
    </div>,
    document.body
  );
};

export default DigitalSignatureModal;
