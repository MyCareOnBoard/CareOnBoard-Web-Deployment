import React, {useState} from "react";
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";

interface SaveDraftModalProps {
    open: boolean;
    isLoading: boolean;
    onOpenChange: (open: boolean) => void;
    onSave: (name: string) => void;
}

export function SaveDraftModal({open, onOpenChange, onSave, isLoading}: SaveDraftModalProps) {
    const [saveName, setSaveName] = useState("");

    const handleSave = () => {
        if (saveName.trim()) {
            onSave(saveName);
            setSaveName("");
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className="bg-white dark:bg-[#1b232b] border border-[#e4e7ea] rounded-[16px] p-[19px] max-w-[426px]">
                <div className="flex flex-col gap-[19px]">
                    <DialogHeader>
                        <DialogTitle className="text-[22px] font-semibold text-[#10141a] dark:text-[#f4f6f7] text-center">
                            Save this for later
                        </DialogTitle>
                    </DialogHeader>

                    <DialogDescription className="text-[14px] text-[#5b636b] dark:text-[#9aa4a8] text-center leading-[1.6] px-6">
                        Do you want to save this application for later? Save this with a name
                    </DialogDescription>

                    <div className="flex flex-col gap-[4px] mx-6 px-[20.5px]">
                        <Label htmlFor="saveName" className="text-[12px] font-normal text-[#10141a] dark:text-[#f4f6f7]">
                            Save name
                        </Label>
                        <Input
                            id="saveName"
                            value={saveName}
                            onChange={(e) => setSaveName(e.target.value)}
                            placeholder="Enter a name"
                            className="h-[44px] bg-white dark:bg-[#151c22] border border-[#dcdfe2] dark:border-white/15 rounded-[10px] px-[16px] text-[14px] text-[#10141a] dark:text-[#f4f6f7] placeholder:text-[#5b636b] dark:placeholder:text-[#9aa4a8]"
                        />
                    </div>

                    <div className="flex items-center justify-center gap-[20px] px-[37px]">
                        <Button
                            type="button"
                            onClick={() => onOpenChange(false)}
                            variant="outline"
                            className="h-10 w-[154px] rounded-[10px] border-[#dcdfe2] text-[14px] font-semibold text-[#10141a] dark:border-white/15 dark:text-[#f4f6f7]"
                        >
                            Go back
                        </Button>
                        <Button
                            type="button"
                            onClick={handleSave}
                            disabled={!saveName.trim()}
                            className="h-10 w-[154px] rounded-[10px] bg-[#003839] text-[14px] font-semibold text-white hover:bg-[#0b4c4d] disabled:opacity-50 dark:bg-[#0f7e7d] dark:hover:bg-[#13908f]"
                        >
                            {isLoading ? "Saving..." : "Save"}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
