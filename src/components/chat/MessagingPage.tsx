/**
 * Unified Messaging Page Component
 * A reusable messaging page component for user, agency, and super-admin panels
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Link, useParams } from "react-router";
import { router } from "@/routes";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { ConfirmDialog, ConfirmDialogContent } from "@/components/ui/confirm-dialog";
import { useAuth } from "@/utils/auth";
import { useToast } from "@/hooks/use-toast";
import { useMessaging } from "@/contexts/MessagingContext";
import { ConversationList } from "@/components/chat/ConversationList";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { NewMessageModal } from "@/components/chat/NewMessageModal";
import { getInitials, sanitizeSearchQuery } from "@/lib/utils/string-utils";
import { matchesAgencyMode } from "@/lib/roleLabel";
import type { AgencyMode } from "@/store/redux/agencyModeSlice";
import { useDebounce } from "@/hooks/useDebounce";
import { withMessagingProvider } from "@/contexts/withMessagingProvider";
import { AgencyPageHeader } from "@/components/agency/AgencyShell";

export type FilterTab = "all" | "dsp" | "staff" | "administration" | "agency";

export interface MessagingPageProps {
    /** Page title displayed in the header */
    pageTitle: string;
    /** Base path for routing (e.g., "/agency/support") */
    basePath: string;
    /** Primary button color (default: "#00b8d4") */
    buttonColor?: string;
    /** Additional container classes */
    containerClassName?: string;
    /** Whether to show filter tabs (DSP, Administration, etc.) */
    showFilterTabs?: boolean;
    /** Whether to show agency name alongside role in conversation list */
    showAgencyName?: boolean;
    /**
     * Active DDD/HHA program mode. When set (agency Support), the conversation
     * list and contact picker are scoped to that program's field staff; shared
     * roles (staff/admin/super) always appear. Omit to disable scoping.
     */
    programMode?: AgencyMode | null;
    /**
     * "panel" is the caregiver/DSP layout: two cards, round avatars, teal bubbles.
     * "agency" is the agency Support layout: the page header, then one card split
     * into the conversation list and the chat.
     */
    variant?: "classic" | "panel" | "agency";
    /** Agency variant: the header's icon and description. */
    pageIcon?: React.ComponentType<{ className?: string }>;
    pageDescription?: React.ReactNode;
    /** Agency variant: link for the chat header's "View profile" button. */
    getProfileHref?: (participant: { uid: string; role: string }) => string | null;
    /** Shown as a "Check our FAQs" link in the panel header. */
    faqHref?: string;
    /** Extra controls beside the title, such as a switch to the support desk. */
    headerSlot?: React.ReactNode;
}

function MessagingPageContent({
    pageTitle,
    basePath,
    buttonColor = "#00b8d4",
    containerClassName = "",
    showFilterTabs = false,
    showAgencyName = false,
    programMode = null,
    variant = "classic",
    faqHref,
    headerSlot,
    pageIcon,
    pageDescription,
    getProfileHref,
}: MessagingPageProps) {
    const panel = variant === "panel";
    const { conversationId } = useParams<{ conversationId?: string }>();
    const { user } = useAuth();
    const { toast } = useToast();
    const messaging = useMessaging();
    const [searchQuery, setSearchQuery] = useState("");
    const [activeTab, setActiveTab] = useState<FilterTab>("all");
    const [isNewMessageModalOpen, setIsNewMessageModalOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [showChatView, setShowChatView] = useState(false);

    // Track which messages have been marked as read to avoid duplicate calls
    const markedAsReadRef = useRef<Set<string>>(new Set());

    // Load conversation from URL parameter
    useEffect(() => {
        if (conversationId && conversationId !== messaging.currentConversation?.id) {
            messaging.selectConversation(conversationId);
        } else if (!conversationId && messaging.currentConversation) {
            messaging.selectConversation(null);
        }
    }, [conversationId, messaging.currentConversation?.id]);

    // Memoized fetch contacts function
    const fetchContacts = useCallback(async (query = "") => {
        try {
            await messaging.getContacts({
                search: sanitizeSearchQuery(query) || undefined,
                scopeKey: programMode || "all",
            });
        } catch (error: any) {
            toast({
                title: "Error",
                description: error.message || "Failed to load contacts",
                variant: "destructive",
            });
        }
    }, [messaging.getContacts, programMode, toast]);

    // Fetch contacts when modal opens
    useEffect(() => {
        if (isNewMessageModalOpen) {
            void fetchContacts();
        }
    }, [fetchContacts, isNewMessageModalOpen]);

    const debouncedConversationSearch = useDebounce(
        sanitizeSearchQuery(searchQuery),
        300,
    );

    useEffect(() => {
        messaging.setConversationQuery({
            search: debouncedConversationSearch || undefined,
            scopeKey: `${activeTab}:${programMode || "all"}`,
        });
    }, [
        activeTab,
        debouncedConversationSearch,
        messaging.setConversationQuery,
        programMode,
    ]);

    // Show chat view when conversation is selected (for mobile)
    useEffect(() => {
        if (messaging.currentConversation && window.innerWidth < 1024) {
            setShowChatView(true);
        }
    }, [messaging.currentConversation?.id]);

    // Reset marked set when conversation changes
    useEffect(() => {
        if (!messaging.currentConversation || !user?.uid) return;
        markedAsReadRef.current.clear();
    }, [messaging.currentConversation?.id, user?.uid]);

    // Mark messages as read
    useEffect(() => {
        if (!messaging.currentConversation || messaging.currentMessages.length === 0 || !user?.uid) return;

        const unreadMessageIds = messaging.currentMessages
            .filter((msg) =>
                msg.senderId !== user.uid &&
                !msg.isRead &&
                !markedAsReadRef.current.has(msg.id)
            )
            .map((msg) => msg.id);

        if (unreadMessageIds.length > 0) {
            unreadMessageIds.forEach(id => markedAsReadRef.current.add(id));
            messaging.markAsRead(messaging.currentConversation.id, unreadMessageIds);
        }
    }, [messaging.currentConversation?.id, messaging.currentMessages.length, user?.uid]);

    const handleSelectConversation = useCallback((id: string) => {
        messaging.selectConversation(id);
        setShowChatView(true);
        router.navigate(`${basePath}/${id}`);
    }, [messaging, basePath]);

    const handleCreateConversation = useCallback(async (selectedUserIds: string[]) => {
        if (selectedUserIds.length === 0) return;

        try {
            const newConversation = await messaging.createConversation(selectedUserIds);
            if (newConversation) {
                handleSelectConversation(newConversation.id);
            }
        } catch (error: any) {
            // Error already handled in context
        } finally {
            setIsNewMessageModalOpen(false);
        }
    }, [messaging, handleSelectConversation]);

    const handleDeleteConversation = useCallback(async () => {
        if (!messaging.currentConversation) return;

        try {
            setIsDeleting(true);
            await messaging.deleteConversation(messaging.currentConversation.id);
            messaging.selectConversation(null);
            router.navigate(basePath);
        } catch (error: any) {
            // Error already handled in context
        } finally {
            setIsDeleting(false);
            setIsDeleteDialogOpen(false);
        }
    }, [messaging, basePath, router]);

    const handleSendMessage = useCallback(async (content: string, attachments?: Array<{ type: "image" | "file"; url: string; name?: string }>) => {
        if (!messaging.currentConversation?.id) {
            toast({
                title: "Error",
                description: "No conversation selected",
                variant: "destructive",
            });
            return;
        }
        await messaging.sendMessage(messaging.currentConversation.id, content, attachments);
    }, [messaging, toast]);

    const handleBackToList = useCallback(() => {
        setShowChatView(false);
        messaging.selectConversation(null);
        router.navigate(basePath);
    }, [messaging, basePath]);

    // Memoized filter change handler
    const handleFilterChange = useCallback((tab: FilterTab) => {
        setActiveTab(tab);
    }, []);

    // Memoized delete dialog handlers
    const handleOpenDeleteDialog = useCallback(() => {
        setIsDeleteDialogOpen(true);
    }, []);

    const handleCloseDeleteDialog = useCallback(() => {
        setIsDeleteDialogOpen(false);
    }, []);

    // Memoize contacts for NewMessageModal (scoped to active program when set)
    const mappedContacts = useMemo(() =>
        messaging.contacts
            .filter(contact => matchesAgencyMode(contact.role, programMode))
            .map(contact => ({
                id: contact.uid,
                name: contact.name,
                role: contact.role,
                agency: contact?.agencyName,
                avatar: getInitials(contact.name),
                image: contact.avatar
            })), [messaging.contacts, programMode]);

    // Generate button hover color (slightly darker)
    const buttonHoverColor = useMemo(() => {
        // Simple darkening by reducing brightness
        const hex = buttonColor.replace("#", "");
        const r = Math.max(0, parseInt(hex.slice(0, 2), 16) - 20);
        const g = Math.max(0, parseInt(hex.slice(2, 4), 16) - 20);
        const b = Math.max(0, parseInt(hex.slice(4, 6), 16) - 20);
        return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
    }, [buttonColor]);

    const conversationList = <ConversationList
        conversations={messaging.conversations}
        selectedConversationId={messaging.currentConversation?.id || null}
        onSelectConversation={handleSelectConversation}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        loading={messaging.conversationsLoading}
        hasMore={messaging.conversationPagination.hasMore}
        loadingMore={messaging.conversationPagination.isLoadingMore}
        onLoadMore={messaging.loadMoreConversations}
        currentUserId={user?.uid}
        filterTab={showFilterTabs ? activeTab : undefined}
        onFilterChange={showFilterTabs ? handleFilterChange : undefined}
        showAgencyName={showAgencyName}
        programMode={programMode}
        variant={variant}
    />;
    const chatPanel = <ChatPanel
        conversation={messaging.currentConversation}
        messages={messaging.currentMessages}
        currentUserId={user?.uid}
        loading={messaging.conversationLoading || messaging.messagesLoading}
        showChatView={showChatView}
        onBackToList={handleBackToList}
        onSendMessage={handleSendMessage}
        onDelete={handleOpenDeleteDialog}
        variant={variant}
        getProfileHref={getProfileHref}
    />;

    return (
        <>
            {variant === "agency" ? <div className="flex h-[calc(100dvh-160px)] min-h-[560px] flex-col gap-5 px-4 py-4 sm:px-6">
                <AgencyPageHeader
                    icon={pageIcon}
                    title={pageTitle}
                    description={pageDescription}
                    className="shrink-0"
                    actions={<>
                        {headerSlot}
                        <button type="button" onClick={() => setIsNewMessageModalOpen(true)}
                            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[10px] bg-[#003839] px-4 text-[13.5px] font-medium text-white transition-colors hover:bg-[#00494a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] dark:bg-[#00a3a7] dark:text-[#06292a] dark:hover:bg-[#33b5b8]">
                            <Plus className="h-4 w-4" aria-hidden="true" />New message
                        </button>
                    </>}
                />
                <div className="flex min-h-0 flex-1 overflow-hidden rounded-[16px] border border-[#e4e7ea] bg-white dark:border-white/10 dark:bg-[#1b232b]">
                    <div className={cn(showChatView ? "hidden" : "flex", "min-h-0 w-full shrink-0 flex-col lg:flex lg:w-[300px] lg:border-r lg:border-[#eceef0] xl:w-[340px] dark:lg:border-white/10")}>{conversationList}</div>
                    {chatPanel}
                </div>
            </div> : panel ? <div className="flex h-[calc(100dvh-160px)] min-h-[480px] flex-col rounded-[20px] bg-white p-4 shadow-[0_1px_2px_rgba(16,40,44,0.06)] sm:p-6 dark:bg-[#1b232b]">
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 pb-4">
                    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
                        <h1 className="text-lg font-semibold text-[#10141a] dark:text-[#f4f6f7]">{pageTitle}</h1>
                        {headerSlot}
                    </div>
                    <div className="flex items-center gap-2">
                        {faqHref && <Link to={faqHref} className="inline-flex h-9 items-center rounded-full bg-[#10141a] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#2a3138] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] dark:bg-[#f4f6f7] dark:text-[#10141a] dark:hover:bg-white">Check our FAQs</Link>}
                        <button type="button" onClick={() => setIsNewMessageModalOpen(true)}
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#e3e8ea] px-4 text-[13px] font-medium text-[#10141a] transition-colors hover:bg-[#f3f5f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007679] dark:border-white/15 dark:text-[#f4f6f7] dark:hover:bg-white/5">
                            <Plus className="h-4 w-4" aria-hidden="true" />New message
                        </button>
                    </div>
                </div>
                <div className="flex min-h-0 flex-1 gap-4">
                    <div className={cn(showChatView ? "hidden" : "flex", "min-h-0 w-full shrink-0 flex-col lg:flex lg:w-[300px] xl:w-[320px]")}>{conversationList}</div>
                    {chatPanel}
                </div>
            </div> : <div className="flex flex-col h-[calc(100vh-160px)] min-h-0">
                {/* Top Header with New Message Button */}
                <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-[#e5e7eb] flex-shrink-0">
                    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
                        <h1 className="text-[20px] sm:text-[24px] md:text-[28px] font-bold text-[#10141a]">{pageTitle}</h1>
                        {headerSlot}
                    </div>
                    <Button
                        onClick={() => setIsNewMessageModalOpen(true)}
                        className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2 sm:py-2.5 text-white rounded-lg font-medium text-sm sm:text-base"
                        style={{
                            backgroundColor: buttonColor,
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = buttonHoverColor)}
                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = buttonColor)}
                    >
                        <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
                        <span className="hidden sm:inline">New Message</span>
                        <span className="sm:hidden">New</span>
                    </Button>
                </div>

                <div className={`flex flex-1 overflow-hidden min-h-0 ${containerClassName}`}>
                    {/* Left Panel - Conversations List (independent scroll) */}
                    <div className={`${showChatView ? 'hidden' : 'flex'} lg:flex flex-col w-full lg:w-[380px] xl:w-[420px] border-r border-[#e5e7eb] flex-shrink-0 min-h-0 overflow-hidden`}>
                        {conversationList}
                    </div>

                    {/* Right Panel - Chat Area */}
                    {chatPanel}
                </div>
            </div>}

            {/* New Message Modal */}
            <NewMessageModal
                open={isNewMessageModalOpen}
                onOpenChange={setIsNewMessageModalOpen}
                isLoadingContacts={messaging.contactsLoading}
                users={mappedContacts}
                onStartChat={handleCreateConversation}
                hasMoreUsers={messaging.contactPagination.hasMore}
                isLoadingMoreUsers={messaging.contactPagination.isLoadingMore}
                onLoadMoreUsers={messaging.loadMoreContacts}
                onSearchChange={fetchContacts}
            />

            {/* Delete Confirmation Dialog */}
            <ConfirmDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <ConfirmDialogContent
                    title="Delete Conversation"
                    description="Are you sure you want to delete this conversation? This action cannot be undone."
                    confirmText="Delete"
                    cancelText="Cancel"
                    onConfirm={handleDeleteConversation}
                    onCancel={handleCloseDeleteDialog}
                    isLoading={isDeleting}
                    loadingText="Deleting..."
                />
            </ConfirmDialog>
        </>
    );
}

export const MessagingPage = withMessagingProvider(MessagingPageContent);
