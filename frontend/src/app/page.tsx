"use client";

import Image from "next/image";
import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "~/context/auth-context";
import { apiRequest } from "~/utils/api-client";
import { io } from "socket.io-client";
import { config } from "~/config";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarIcon, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { cn } from "~/utils/cn";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { Calendar } from "~/components/ui/calendar";
import { useTheme } from "next-themes";
import { Input } from "~/components/ui/input";
import { Textarea } from "~/components/ui/textarea";
import { Select } from "~/components/ui/select";
import { Button } from "~/components/ui/button";

interface Attachment {
  id: string;
  name: string;
  url: string;
  createdAt: string;
}

interface ActivityLog {
  id: string;
  taskId: string;
  taskTitle: string;
  userId: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  action: string;
  changes: string;
  createdAt: string;
}

interface Task {
  id: string;
  title: string;
  description: string | null;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  priority: "LOW" | "MEDIUM" | "HIGH";
  dueDate: string | null;
  createdAt: string;
  attachments?: Attachment[];
  user?: {
    id: string;
    name: string;
    email: string;
    avatarUrl?: string | null;
  };
}

const formSchema = z.object({
  title: z.string().min(1, "Title is required").max(200, "Title must be less than 200 characters"),
  description: z.string().max(1000, "Description must be less than 1000 characters").optional().nullable(),
  status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED"]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
  dueDate: z.date().optional().nullable(),
});

export default function HomePage() {
  // 1. Fetch user profile, authentication state, and registration/avatar hooks from our custom AuthContext.
  const { user, isAuthenticated, isLoading, logout, updateProfile, generateAvatar, uploadAvatar } = useAuth();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  
  // Mounted state tracks if the page is running on client browser to safely toggle client-side features without React hydration errors.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // 2. Tasks state to store the list of task items returned from NestJS backend.
  const [tasks, setTasks] = useState<Task[]>([]);
  const [totalTasks, setTotalTasks] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isTasksLoading, setIsTasksLoading] = useState(true);
  const [tasksError, setTasksError] = useState<string | null>(null);

  // 3. Filtering & pagination parameters used in query strings when requesting tasks.
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string[]>([
    "PENDING",
    "IN_PROGRESS",
    "COMPLETED",
  ]);
  const [priorityFilter, setPriorityFilter] = useState<string>("");
  const [sortBy, setSortBy] = useState<"dueDate" | "priority" | "createdAt">("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const limit = 10; // Number of tasks retrieved per pagination page

  // 4. Modal and Form states to switch between Task creation and details editing.
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isFormSubmitting, setIsFormSubmitting] = useState(false);
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);

  // 5. Profile settings state to control avatar uploads or custom name modifications.
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [isProfileUpdating, setIsProfileUpdating] = useState(false);
  const [isGeneratingAvatar, setIsGeneratingAvatar] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // 6. Administrative states to track all registered users (for ADMIN to filter tasks by owner).
  const [allUsers, setAllUsers] = useState<{ id: string; name: string; email: string; role: string }[]>([]);
  const [selectedUserFilter, setSelectedUserFilter] = useState<string>("");

  // 7. Activity logs state to track history edits of a specific task.
  const [taskActivityLogs, setTaskActivityLogs] = useState<ActivityLog[]>([]);
  const [isActivityLoading, setIsActivityLoading] = useState(false);

  // 8. Modal tab state to toggle between "edit" details form and "activity" logs history.
  const [modalTab, setModalTab] = useState<"edit" | "activity">("edit");

  // 9. Admin global audit panel state to query system-wide activity feeds.
  const [showAdminActivity, setShowAdminActivity] = useState(false);
  const [adminActivityLogs, setAdminActivityLogs] = useState<ActivityLog[]>([]);
  const [isAdminActivityLoading, setIsAdminActivityLoading] = useState(false);

  // 10. Fetch all users for administrator filtering.
  useEffect(() => {
    if (user?.role === "ADMIN" && isAuthenticated) {
      apiRequest<{ id: string; name: string; email: string; role: string }[]>("/auth/users", {
        method: "GET",
      })
        .then((data) => setAllUsers(data))
        .catch(console.error);
    }
  }, [user, isAuthenticated]);

  // Fetch activity logs for the current task
  const fetchTaskActivityLogs = useCallback(async (taskId: string) => {
    setIsActivityLoading(true);
    try {
      const data = await apiRequest<ActivityLog[]>(`/tasks/${taskId}/activity`, {
        method: "GET",
      });
      setTaskActivityLogs(data);
    } catch (err) {
      console.error("Failed to fetch activity logs:", err);
    } finally {
      setIsActivityLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!editingTaskId || modalMode !== "edit") {
      setTaskActivityLogs([]);
      return;
    }
    fetchTaskActivityLogs(editingTaskId).catch(console.error);
  }, [editingTaskId, modalMode, fetchTaskActivityLogs]);

  // Fetch admin global activity logs
  const fetchAdminActivityLogs = useCallback(async () => {
    setIsAdminActivityLoading(true);
    try {
      const data = await apiRequest<ActivityLog[]>("/tasks/admin/activity", {
        method: "GET",
      });
      setAdminActivityLogs(data);
    } catch (err) {
      console.error("Failed to fetch admin activity logs:", err);
    } finally {
      setIsAdminActivityLoading(false);
    }
  }, []);

  useEffect(() => {
    if (showAdminActivity && user?.role === "ADMIN") {
      fetchAdminActivityLogs().catch(console.error);
    }
  }, [showAdminActivity, user, fetchAdminActivityLogs]);

  const openProfileModal = () => {
    setProfileName(user?.name ?? "");
    setProfileError(null);
    setIsProfileModalOpen(true);
  };

  const handleSaveProfile = async () => {
    if (!profileName.trim()) {
      setProfileError("Name is required");
      return;
    }
    setIsProfileUpdating(true);
    setProfileError(null);
    try {
      await updateProfile(profileName);
      setIsProfileModalOpen(false);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to update profile";
      setProfileError(message);
    } finally {
      setIsProfileUpdating(false);
    }
  };

  const handleGenerateAvatar = async () => {
    setIsGeneratingAvatar(true);
    setProfileError(null);
    try {
      await generateAvatar();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to generate avatar";
      setProfileError(message);
    } finally {
      setIsGeneratingAvatar(false);
    }
  };

  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setProfileError("Please select an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError("Image size must be less than 5MB.");
      return;
    }

    setIsUploadingAvatar(true);
    setProfileError(null);
    try {
      await uploadAvatar(file);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to upload avatar.";
      setProfileError(message);
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  // Task attachments state
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [newAttachments, setNewAttachments] = useState<{ name: string; file: File }[]>([]);

  const handleNewAttachmentSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setAttachmentError("File size must be less than 10MB.");
      return;
    }

    setNewAttachments((prev) => [...prev, { name: file.name, file }]);
    e.target.value = "";
  };

  const handleRemoveNewAttachment = (index: number) => {
    setNewAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const currentEditingTask = tasks.find((t) => t.id === editingTaskId);

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingTaskId) return;

    if (file.size > 10 * 1024 * 1024) {
      setAttachmentError("File size must be less than 10MB.");
      return;
    }

    setIsUploadingAttachment(true);
    setAttachmentError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);

      await apiRequest(`/tasks/${editingTaskId}/attachments`, {
        method: "POST",
        body: formData,
      });

      await fetchTasks();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to upload attachment.";
      setAttachmentError(message);
    } finally {
      setIsUploadingAttachment(false);
      e.target.value = "";
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!editingTaskId || !confirm("Are you sure you want to delete this attachment?")) return;

    const rollbackTasks = [...tasks];
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id === editingTaskId) {
          return {
            ...t,
            attachments: t.attachments?.filter((att) => att.id !== attachmentId),
          };
        }
        return t;
      })
    );
    setAttachmentError(null);

    try {
      await apiRequest(`/tasks/${editingTaskId}/attachments/${attachmentId}`, {
        method: "DELETE",
      });

      await fetchTasks();
    } catch (err: unknown) {
      setTasks(rollbackTasks);
      const message = err instanceof Error ? err.message : "Failed to delete attachment.";
      setAttachmentError(message);
    }
  };

  // React Hook Form setup
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      description: "",
      status: "PENDING",
      priority: "MEDIUM",
      dueDate: null,
    },
  });

  const taskTitle = watch("title");
  const watchedDueDate = watch("dueDate");

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/login");
    }
  }, [isAuthenticated, isLoading, router]);

  // Admin view all tasks toggle
  const [viewAll, setViewAll] = useState(false);

  // Fetch tasks
  const fetchTasks = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsTasksLoading(true);
    setTasksError(null);

    try {
      const endpoint = viewAll && user?.role === "ADMIN" ? "/tasks/admin/all" : "/tasks";
      const data = await apiRequest<{
        tasks: Task[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      }>(endpoint, {
        method: "GET",
        params: {
          search,
          status: statusFilter || undefined,
          priority: priorityFilter || undefined,
          userId: viewAll && user?.role === "ADMIN" && selectedUserFilter ? selectedUserFilter : undefined,
          sortBy,
          sortOrder,
          page,
          limit,
        },
      });

      setTasks(data.tasks);
      setTotalTasks(data.total);
      setTotalPages(data.totalPages);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load tasks.";
      setTasksError(message);
    } finally {
      setIsTasksLoading(false);
    }
  }, [isAuthenticated, search, statusFilter, priorityFilter, selectedUserFilter, sortBy, sortOrder, page, limit, viewAll, user?.role]);

  // Trigger task fetch on filter changes
  useEffect(() => {
    fetchTasks().catch(console.error);
  }, [fetchTasks]);

  // 11. Real-time Updates via Socket.io
  // Establishing a WebSocket connection keeps our task lists updated in real-time.
  // Whenever any user or admin edits/deletes/creates a task, the NestJS server broadcasts
  // a "task_update" event, telling our client to refresh its data automatically.
  useEffect(() => {
    if (!isAuthenticated || !user) return;

    const token = localStorage.getItem("accessToken");
    if (!token) return;

    // Connect to backend Socket.io server using the accessToken for authentication.
    const socket = io(config.apiUrl, {
      auth: {
        token,
      },
      transports: ["websocket", "polling"], // Try websockets first, fallback to long-polling
    });

    socket.on("connect", () => {
      console.log("WebSocket client connected to TaskFlow Realtime Server");
    });

    // Handle incoming real-time task events.
    socket.on("task_update", (data: { action: string; userId: string; taskId: string }) => {
      console.log("Realtime Task Update received:", data);
      
      // A. Refetch task list to refresh the dashboard details.
      fetchTasks().catch(console.error);

      // B. If the current user is an admin looking at system audit log, refresh the logs.
      if (user.role === "ADMIN" && showAdminActivity) {
        fetchAdminActivityLogs().catch(console.error);
      }

      // C. If the updated task is currently open in the edit/activity modal, refresh its timeline.
      if (editingTaskId && editingTaskId === data.taskId) {
        fetchTaskActivityLogs(editingTaskId).catch(console.error);
      }
    });

    socket.on("connect_error", (err) => {
      console.error("Realtime connection error:", err.message);
    });

    // Cleanup function: Closes the socket when the component unmounts to prevent memory leaks or duplicate connections.
    return () => {
      socket.disconnect();
    };
  }, [
    isAuthenticated,
    user,
    fetchTasks,
    showAdminActivity,
    fetchAdminActivityLogs,
    editingTaskId,
    fetchTaskActivityLogs,
  ]);
  // Handle Search Input Change
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setPage(1); // Reset to first page
  };

  const handleStatusFilterToggle = (status: string) => {
    setStatusFilter((prev) =>
      prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
    );
    setPage(1);
  };

  const handleStatusFilterSelectAll = () => {
    setStatusFilter((prev) =>
      prev.length === 3 ? [] : ["PENDING", "IN_PROGRESS", "COMPLETED"]
    );
    setPage(1);
  };

  const handlePriorityFilterChange = (priority: string) => {
    setPriorityFilter(priority);
    setPage(1);
  };

  const toggleSortOrder = () => {
    setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
  };

  // Open Create Modal
  const openCreateModal = () => {
    setModalMode("create");
    setModalTab("edit");
    setEditingTaskId(null);
    setNewAttachments([]);
    setAttachmentError(null);
    reset({
      title: "",
      description: "",
      status: "PENDING",
      priority: "MEDIUM",
      dueDate: null,
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (task: Task) => {
    setModalMode("edit");
    setModalTab("edit");
    setEditingTaskId(task.id);
    reset({
      title: task.title,
      description: task.description ?? "",
      status: task.status,
      priority: task.priority,
      dueDate: task.dueDate ? new Date(task.dueDate) : null,
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  // 12. Submit Modal Form (Creates or Updates Tasks)
  // This uses an "Optimistic UI Update" pattern. We immediately update the React state
  // to reflect changes on screen BEFORE the network request returns. If the network call
  // fails, we rollback the UI state to what it was before. This makes the UI feel super fast!
  const onSubmit = async (data: z.infer<typeof formSchema>) => {
    setFormErrors({});
    setIsFormSubmitting(true);

    const payload = {
      ...data,
      dueDate: data.dueDate ? data.dueDate.toISOString() : null,
    };

    // Keep copies for rolling back in case the API request fails.
    const rollbackTasks = [...tasks];
    const rollbackTotalTasks = totalTasks;

    // Optimistic UI updates
    if (modalMode === "create") {
      const tempId = `temp-${Date.now()}`;
      const tempTask: Task = {
        id: tempId,
        title: payload.title,
        description: payload.description ?? null,
        status: payload.status,
        priority: payload.priority,
        dueDate: payload.dueDate,
        createdAt: new Date().toISOString(),
        attachments: [],
      };
      setTasks((prev) => [tempTask, ...prev]);
      setTotalTasks((prev) => prev + 1);
    } else {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === editingTaskId
            ? {
                ...t,
                title: payload.title,
                description: payload.description ?? null,
                status: payload.status,
                priority: payload.priority,
                dueDate: payload.dueDate,
              }
            : t
        )
      );
    }

    setIsModalOpen(false);

    try {
      if (modalMode === "create") {
        const createdTask = await apiRequest<Task>("/tasks", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        if (newAttachments.length > 0) {
          for (const item of newAttachments) {
            const formData = new FormData();
            formData.append("file", item.file);
            await apiRequest(`/tasks/${createdTask.id}/attachments`, {
              method: "POST",
              body: formData,
            });
          }
        }
      } else {
        await apiRequest<Task>(`/tasks/${editingTaskId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      }

      await fetchTasks();
    } catch (err: unknown) {
      // Rollback on failure
      setTasks(rollbackTasks);
      setTotalTasks(rollbackTotalTasks);
      const message = err instanceof Error ? err.message : "Failed to save task.";
      alert(message);
    } finally {
      setIsFormSubmitting(false);
    }
  };

  // Generate description with AI based on title
  const generateDescriptionWithAi = async () => {
    if (!taskTitle?.trim()) return;
    setIsGeneratingDescription(true);
    setFormErrors((prev) => ({ ...prev, description: "" }));

    try {
      const data = await apiRequest<{ description: string }>("/tasks/generate-description", {
        method: "POST",
        body: JSON.stringify({ title: taskTitle }),
      });
      setValue("description", data.description);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to generate description.";
      setFormErrors((prev) => ({ ...prev, description: message }));
    } finally {
      setIsGeneratingDescription(false);
    }
  };

  // Delete Task
  const handleDeleteTask = async (id: string) => {
    if (!confirm("Are you sure you want to delete this task?")) return;

    const rollbackTasks = [...tasks];
    const rollbackTotalTasks = totalTasks;

    // Optimistic update
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setTotalTasks((prev) => Math.max(0, prev - 1));

    try {
      await apiRequest<{ message: string }>(`/tasks/${id}`, {
        method: "DELETE",
      });
      await fetchTasks();
    } catch (err: unknown) {
      // Rollback on failure
      setTasks(rollbackTasks);
      setTotalTasks(rollbackTotalTasks);
      const message = err instanceof Error ? err.message : "Failed to delete task.";
      alert(message);
    }
  };

  // Quick Toggle Task Completion
  const handleToggleComplete = async (task: Task) => {
    const newStatus = task.status === "COMPLETED" ? "PENDING" : "COMPLETED";

    const rollbackTasks = [...tasks];

    // Optimistic update
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: newStatus } : t))
    );

    try {
      await apiRequest<Task>(`/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });
      await fetchTasks();
    } catch (err: unknown) {
      // Rollback on failure
      setTasks(rollbackTasks);
      const message = err instanceof Error ? err.message : "Failed to update task status.";
      alert(message);
    }
  };

  if (isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6 lg:px-8 transition-colors duration-200">
      {/* Glows */}
      <div className="absolute top-0 right-1/4 h-96 w-96 rounded-full bg-indigo-600/5 blur-3xl opacity-50 dark:opacity-100"></div>
      <div className="absolute top-1/2 left-1/4 h-96 w-96 rounded-full bg-emerald-600/5 blur-3xl opacity-50 dark:opacity-100"></div>

      <div className="relative z-10 mx-auto max-w-6xl">
        {/* Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-900 pb-6 mb-8">
          <div className="flex items-center gap-3">
            {user?.avatarUrl ? (
              <Image
                src={user.avatarUrl}
                alt={user.name || "User Avatar"}
                width={40}
                height={40}
                unoptimized
                className="h-10 w-10 rounded-full object-cover border border-slate-200 dark:border-slate-800 shadow-inner"
              />
            ) : (
              <div className="h-10 w-10 rounded-full bg-indigo-600/10 dark:bg-indigo-600/25 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center font-bold text-base shadow-inner">
                {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
              </div>
            )}
            <div>
              <span className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Task<span className="text-indigo-600 dark:text-indigo-400">Flow</span>
              </span>
              <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
                Welcome back,{" "}
                <button
                  onClick={openProfileModal}
                  className="text-slate-800 dark:text-slate-200 font-semibold hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline transition-all cursor-pointer text-left focus:outline-none"
                >
                  {user?.name}
                </button>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5 sm:gap-3 items-center">
            {/* Theme Toggle Button */}
            <button
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white/40 dark:bg-slate-900/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
              title="Toggle theme"
            >
              {mounted && theme === "dark" ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m12.728 12.728l.707-.707M12 8a4 4 0 100 8 4 4 0 000-8z" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              )}
            </button>
            <button
              onClick={openProfileModal}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/45 dark:bg-slate-900/40 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-500 dark:text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              Settings
            </button>
            <button
              onClick={openCreateModal}
              className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-500 transition-all transform hover:-translate-y-[1px] active:translate-y-0 cursor-pointer"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              New Task
            </button>
            <button
              onClick={() => logout()}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/45 dark:bg-slate-900/40 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </header>

        {user?.role === "ADMIN" && (
          <div className="flex flex-col gap-4 mb-6 p-4 rounded-2xl bg-indigo-500/5 dark:bg-indigo-500/10 border border-indigo-500/10 dark:border-indigo-500/20 backdrop-blur-xl transition-colors duration-200">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="flex h-2.5 w-2.5 rounded-full bg-indigo-500 animate-pulse" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Administrative Control Panel
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant={showAdminActivity ? "default" : "outline"}
                  size="sm"
                  onClick={() => setShowAdminActivity(!showAdminActivity)}
                  className="rounded-xl transition-all cursor-pointer font-bold text-xs"
                >
                  {showAdminActivity ? "Hide System Activity" : "View System Activity"}
                </Button>
                <Button
                  variant={viewAll ? "default" : "outline"}
                  size="sm"
                  onClick={() => {
                    setViewAll(!viewAll);
                    setPage(1);
                    setSelectedUserFilter("");
                  }}
                  className="rounded-xl transition-all cursor-pointer font-bold shrink-0 shadow-sm text-xs"
                >
                  {viewAll ? "Show My Tasks Only" : "Show All Users' Tasks"}
                </Button>
              </div>
            </div>

            {viewAll && allUsers.length > 0 && (
              <div className="flex items-center gap-3 border-t border-slate-205 dark:border-slate-800/60 pt-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Filter by User:</span>
                <Select
                  value={selectedUserFilter}
                  onChange={(e) => {
                    setSelectedUserFilter(e.target.value);
                    setPage(1);
                  }}
                  className="max-w-xs text-xs"
                >
                  <option value="" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">All Users</option>
                  {allUsers.map((u) => (
                    <option key={u.id} value={u.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs">
                      {u.name} ({u.email}) [{u.role}]
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
        )}

        {/* Admin Global Activity Panel */}
        {user?.role === "ADMIN" && showAdminActivity && (
          <section className="bg-slate-900/10 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-805 rounded-2xl p-6 mb-6 transition-all duration-200">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                </svg>
                System-Wide Activity Audit Log
              </h3>
              <button
                type="button"
                onClick={() => fetchAdminActivityLogs()}
                className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-semibold focus:outline-none flex items-center gap-1 cursor-pointer"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 7.89H18" />
                </svg>
                Refresh Log
              </button>
            </div>

            {isAdminActivityLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
              </div>
            ) : adminActivityLogs.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 italic text-center py-4 bg-white/40 dark:bg-slate-950/20 rounded-xl border border-slate-200/50 dark:border-slate-800">
                No system activity recorded yet.
              </p>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {adminActivityLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 bg-white dark:bg-slate-950 border border-slate-205 dark:border-slate-900 rounded-xl text-xs flex flex-col gap-2 shadow-sm transition-all hover:border-slate-300 dark:hover:border-slate-800"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-250">
                        {log.user?.name || "Unknown"} ({log.user?.email || "N/A"})
                      </span>
                      <span className="text-slate-400 dark:text-slate-500">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div>
                      <span className="inline-block px-1.5 py-0.5 rounded font-mono text-[10px] uppercase font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/10 mr-2">
                        {log.action}
                      </span>
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        Task: <span className="font-semibold text-slate-850 dark:text-slate-100">{log.taskTitle}</span>
                      </span>
                    </div>
                    {log.changes && (
                      <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/50 text-slate-650 dark:text-slate-400 font-mono text-[10px] overflow-x-auto whitespace-pre-wrap border border-slate-100 dark:border-slate-900/80">
                        {log.changes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Filters and Controls */}
        <section className="bg-white/50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-900 rounded-2xl p-4 mb-6 transition-all duration-200">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            {/* Search */}
            <div className="relative md:col-span-2">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-slate-400 dark:text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </span>
              <input
                type="text"
                placeholder="Search tasks by title..."
                value={search}
                onChange={handleSearchChange}
                className="w-full pl-10 pr-4 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all text-sm"
              />
            </div>

            {/* Status Filter */}
            <div>
              <Popover>
                <PopoverTrigger asChild>
                  <button className="flex h-10 w-full items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/80 px-3 py-2 text-sm text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all cursor-pointer">
                    <span className="truncate">
                      {statusFilter.length === 3
                        ? "All Statuses"
                        : statusFilter.length === 0
                        ? "No Statuses"
                        : statusFilter
                            .map((s) => (s === "IN_PROGRESS" ? "In Progress" : s.charAt(0) + s.slice(1).toLowerCase()))
                            .join(", ")}
                    </span>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-400 dark:text-slate-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-56 p-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg">
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => handleStatusFilterSelectAll()}
                      className="flex items-center justify-between px-2.5 py-1.5 w-full text-left text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-lg transition-colors cursor-pointer"
                    >
                      <span>{statusFilter.length === 3 ? "Clear All" : "Select All"}</span>
                    </button>
                    <hr className="border-slate-100 dark:border-slate-800/60 my-1" />
                    {["PENDING", "IN_PROGRESS", "COMPLETED"].map((status) => {
                      const isChecked = statusFilter.includes(status);
                      return (
                        <label
                          key={status}
                          className="flex items-center gap-2.5 px-2.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-900/60 rounded-lg cursor-pointer transition-colors text-sm text-slate-700 dark:text-slate-300"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleStatusFilterToggle(status)}
                            className="h-4 w-4 rounded border-slate-300 dark:border-slate-800 text-indigo-600 focus:ring-indigo-500 bg-white dark:bg-slate-950 accent-indigo-600"
                          />
                          <span>
                            {status === "PENDING"
                              ? "Pending"
                              : status === "IN_PROGRESS"
                              ? "In Progress"
                              : "Completed"}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* Priority Filter */}
            <div>
              <Select
                value={priorityFilter}
                onChange={(e) => handlePriorityFilterChange(e.target.value)}
                className="w-full min-w-[140px]"
              >
                <option value="" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">All Priorities</option>
                <option value="LOW" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Low Priority</option>
                <option value="MEDIUM" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Medium Priority</option>
                <option value="HIGH" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">High Priority</option>
              </Select>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 items-center justify-between border-t border-slate-200 dark:border-slate-900/50 mt-4 pt-4">
            <div className="flex flex-wrap gap-2 text-sm text-slate-500 dark:text-slate-400">
              <span className="font-medium self-center">Sort by:</span>
              <button
                onClick={() => setSortBy("createdAt")}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  sortBy === "createdAt"
                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                Date Created
              </button>
              <button
                onClick={() => setSortBy("dueDate")}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  sortBy === "dueDate"
                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                Due Date
              </button>
              <button
                onClick={() => setSortBy("priority")}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  sortBy === "priority"
                    ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-semibold"
                    : "hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                Priority
              </button>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={toggleSortOrder}
                className="flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-lg transition-all cursor-pointer"
              >
                <span>Order:</span>
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">{sortOrder.toUpperCase()}</span>
                {sortOrder === "asc" ? (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12" />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h13M3 8h9m-9 4h9m5-4v12m0 0l-4-4m4 4l4-4" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Task List Container */}
        {tasksError && (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/20 p-4 text-center text-rose-400 mb-6">
            {tasksError}
          </div>
        )}

        {isTasksLoading && tasks.length === 0 ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="animate-pulse bg-white/40 dark:bg-slate-900/30 border border-slate-200 dark:border-slate-900 rounded-2xl p-6 h-28"></div>
            ))}
          </div>
        ) : tasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center bg-white/40 dark:bg-slate-900/20 border border-dashed border-slate-200 dark:border-slate-900 rounded-2xl py-16 px-4 text-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-slate-400 dark:text-slate-600 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
            <h3 className="text-lg font-semibold text-slate-700 dark:text-slate-300">No tasks found</h3>
            <p className="text-sm text-slate-500 mt-1 max-w-sm">
              {search || statusFilter || priorityFilter
                ? "No tasks match your current filter settings. Try resetting them."
                : "Get started by creating your very first task!"}
            </p>
            {!search && !statusFilter && !priorityFilter && (
              <button
                onClick={openCreateModal}
                className="mt-6 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition-all cursor-pointer"
              >
                Create Task
              </button>
            )}
          </div>
        ) : (
          <div className={cn("space-y-3 transition-opacity duration-200", isTasksLoading && "opacity-60 pointer-events-none")}>
            {tasks.map((task) => {
              const isCompleted = task.status === "COMPLETED";
              return (
                <div
                  key={task.id}
                  className={`group bg-white/50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-900 rounded-2xl p-5 hover:border-slate-300 dark:hover:border-slate-800 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    isCompleted ? "opacity-75" : ""
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <button
                      onClick={() => handleToggleComplete(task)}
                      className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all cursor-pointer ${
                        isCompleted
                          ? "bg-emerald-500 border-emerald-500 text-white"
                          : "border-slate-300 dark:border-slate-700 hover:border-indigo-500"
                      }`}
                    >
                      {isCompleted && (
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                    <div>
                      <h4 className={`text-base font-bold text-slate-900 dark:text-slate-100 ${isCompleted ? "line-through text-slate-400 dark:text-slate-500" : ""}`}>
                        {task.title}
                      </h4>
                      {task.description && (
                        <p className={`text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl ${isCompleted ? "line-through text-slate-400/85 dark:text-slate-600" : ""}`}>
                          {task.description}
                        </p>
                      )}
                      {task.attachments && task.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2 pb-1">
                          {task.attachments.map((att) => (
                            <a
                              key={att.id}
                              href={att.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/50 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-all font-medium"
                            >
                              <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                              </svg>
                              <span className="max-w-[140px] truncate">{att.name}</span>
                            </a>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2 items-center mt-3">
                        {/* Status badge */}
                        <span
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                            task.status === "COMPLETED"
                              ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-400"
                              : task.status === "IN_PROGRESS"
                              ? "bg-amber-500/5 border-amber-500/20 text-amber-400"
                              : "bg-rose-500/5 border-rose-500/20 text-rose-400"
                          }`}
                        >
                          {task.status.replace("_", " ")}
                        </span>

                        {/* Priority badge */}
                        <span
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                            task.priority === "HIGH"
                              ? "bg-rose-500/5 border-rose-500/20 text-rose-400"
                              : task.priority === "MEDIUM"
                              ? "bg-amber-500/5 border-amber-500/20 text-amber-400"
                              : "bg-blue-500/5 border-blue-500/20 text-blue-400"
                          }`}
                        >
                          {task.priority}
                        </span>

                        {/* Owner badge (for admin all tasks overview) */}
                        {task.user && (
                          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full border bg-indigo-500/5 border-indigo-500/20 text-indigo-600 dark:text-indigo-400">
                            Owner: {task.user.name} ({task.user.email})
                          </span>
                        )}

                        {/* Due Date badge */}
                        {task.dueDate && (
                          <span className="text-xs text-slate-500 flex items-center gap-1">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            {new Date(task.dueDate).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Task Action Buttons */}
                  <div className="flex items-center gap-2 self-end md:self-center">
                    <button
                      onClick={() => openEditModal(task)}
                      className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl transition-all cursor-pointer"
                      title="Edit task"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => handleDeleteTask(task.id)}
                      className="p-2 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-900/30 rounded-xl transition-all cursor-pointer"
                      title="Delete task"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-900 mt-6 pt-6">
            <div className="text-sm text-slate-550 dark:text-slate-400">
              Showing page <span className="font-semibold text-slate-800 dark:text-slate-200">{page}</span> of{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-200">{totalPages}</span> ({totalTasks} total tasks)
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-4 py-2 border border-slate-200 dark:border-slate-900 rounded-xl bg-white dark:bg-slate-900/20 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 text-sm font-semibold disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-4 py-2 border border-slate-200 dark:border-slate-900 rounded-xl bg-white dark:bg-slate-900/20 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 text-sm font-semibold disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Task Creation & Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Overlay */}
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setIsModalOpen(false)}></div>

          {/* Modal Content */}
          <div className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 overflow-hidden">
            <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {modalMode === "create" ? "Create New Task" : "Edit Task"}
            </h3>

            {modalMode === "edit" && (
              <div className="flex border-b border-slate-200 dark:border-slate-800 mt-4 mb-2">
                <button
                  type="button"
                  onClick={() => setModalTab("edit")}
                  className={`flex-1 pb-2 text-sm font-semibold transition-all border-b-2 ${
                    modalTab === "edit"
                      ? "border-indigo-500 text-indigo-600 dark:text-indigo-400 font-bold"
                      : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-350"
                  }`}
                >
                  Edit Details
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab("activity")}
                  className={`flex-1 pb-2 text-sm font-semibold transition-all border-b-2 ${
                    modalTab === "activity"
                      ? "border-indigo-500 text-indigo-600 dark:text-indigo-400 font-bold"
                      : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-350"
                  }`}
                >
                  Activity History
                </button>
              </div>
            )}

            {formErrors.form && (
              <div className="mt-4 rounded-lg bg-rose-500/10 border border-rose-500/20 p-3 text-sm text-rose-600 dark:text-rose-400">
                {formErrors.form}
              </div>
            )}

            {modalMode === "edit" && modalTab === "activity" ? (
              <div className="mt-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-700 dark:text-slate-300">Activity Timeline</h4>
                  <span className="text-xs text-slate-500">Showing recent updates</span>
                </div>

                {isActivityLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
                  </div>
                ) : taskActivityLogs.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 italic text-center py-6 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-150 dark:border-slate-850">
                    No activity recorded for this task yet.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                    {taskActivityLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-900 rounded-xl text-xs flex flex-col gap-1.5 shadow-sm"
                      >
                        <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500">
                          <span className="font-semibold text-slate-600 dark:text-slate-400">
                            {log.user?.name || "System"}
                          </span>
                          <span>{new Date(log.createdAt).toLocaleString()}</span>
                        </div>
                        <div>
                          <span className="inline-block px-1 py-0.2 rounded font-mono text-[9px] uppercase font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 mr-2 border border-indigo-500/5">
                            {log.action}
                          </span>
                          <span className="text-slate-700 dark:text-slate-300 font-medium">
                            {log.action === "CREATE"
                              ? "Created the task"
                              : log.action === "UPDATE"
                              ? "Updated task details"
                              : log.action === "DELETE"
                              ? "Deleted the task"
                              : log.action === "ATTACHMENT_UPLOAD"
                              ? "Uploaded an attachment"
                              : log.action === "ATTACHMENT_DELETE"
                              ? "Deleted an attachment"
                              : "Performed action"}
                          </span>
                        </div>
                        {log.changes && (
                          <div className="p-2 rounded bg-white dark:bg-slate-900 text-slate-550 dark:text-slate-400 font-mono text-[10px] overflow-x-auto whitespace-pre-wrap border border-slate-105 dark:border-slate-805">
                            {log.changes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-end pt-4 border-t border-slate-200 dark:border-slate-800 mt-6">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsModalOpen(false)}
                  >
                    Close
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">Title</label>
                <Input
                  type="text"
                  {...register("title")}
                  className={cn(
                    errors.title && "border-rose-500/50 focus-visible:ring-rose-500"
                  )}
                  placeholder="Complete frontend assignment..."
                />
                {errors.title && <p className="mt-1 text-xs text-rose-500 dark:text-rose-400 font-medium">{errors.title.message}</p>}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Description</label>
                  <button
                    type="button"
                    onClick={generateDescriptionWithAi}
                    disabled={isGeneratingDescription || !taskTitle?.trim()}
                    className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 dark:hover:text-indigo-300 font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none cursor-pointer"
                    title={!taskTitle?.trim() ? "Please enter a task title first" : "Generate task description using AI"}
                  >
                    {isGeneratingDescription ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 dark:text-indigo-400" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 animate-pulse text-indigo-600 dark:text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                        Generate with AI
                      </>
                    )}
                  </button>
                </div>
                <Textarea
                  {...register("description")}
                  rows={3}
                  className={cn(
                    errors.description && "border-rose-500/50 focus-visible:ring-rose-500"
                  )}
                  placeholder={!taskTitle?.trim() ? "Enter a title to unlock AI generation, or write details here..." : "Task details..."}
                />
                {errors.description && <p className="mt-1 text-xs text-rose-500 dark:text-rose-400 font-medium">{errors.description.message}</p>}
                {formErrors.description && <p className="mt-1 text-xs text-rose-500 dark:text-rose-400 font-medium">{formErrors.description}</p>}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">Status</label>
                  <Select
                    {...register("status")}
                  >
                    <option value="PENDING" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Pending</option>
                    <option value="IN_PROGRESS" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">In Progress</option>
                    <option value="COMPLETED" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Completed</option>
                  </Select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">Priority</label>
                  <Select
                    {...register("priority")}
                  >
                    <option value="LOW" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Low</option>
                    <option value="MEDIUM" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Medium</option>
                    <option value="HIGH" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">High</option>
                  </Select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">Due Date</label>
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/80 px-4 py-2.5 text-sm text-slate-700 dark:text-slate-300 transition-all hover:bg-slate-100 dark:hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer",
                        !watchedDueDate && "text-slate-400 dark:text-slate-500"
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <CalendarIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        {watchedDueDate ? format(watchedDueDate, "PPP") : "Pick a date"}
                      </span>
                      {watchedDueDate && (
                        <span 
                          onClick={(e) => {
                            e.stopPropagation();
                            setValue("dueDate", null);
                          }}
                          className="text-xs text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 px-1 cursor-pointer"
                        >
                          Clear
                        </span>
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={watchedDueDate ?? undefined}
                      onSelect={(date) => setValue("dueDate", date ?? null)}
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 mt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Attachments</label>
                  <button
                    type="button"
                    onClick={() => {
                      if (modalMode === "create") {
                        document.getElementById("new-attachment-input")?.click();
                      } else {
                        document.getElementById("attachment-input")?.click();
                      }
                    }}
                    disabled={isUploadingAttachment}
                    className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 dark:hover:text-indigo-300 font-semibold transition-all disabled:opacity-40 cursor-pointer"
                  >
                    {isUploadingAttachment ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Uploading...
                      </>
                    ) : (
                      <>
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                        </svg>
                        Add File
                      </>
                    )}
                  </button>
                  <input
                    type="file"
                    id="attachment-input"
                    className="hidden"
                    onChange={handleUploadAttachment}
                  />
                  <input
                    type="file"
                    id="new-attachment-input"
                    className="hidden"
                    onChange={handleNewAttachmentSelected}
                  />
                </div>

                {attachmentError && (
                  <p className="text-xs text-rose-500 dark:text-rose-450 font-medium bg-rose-500/10 border border-rose-500/20 p-2.5 rounded-xl">{attachmentError}</p>
                )}

                {modalMode === "create" ? (
                  newAttachments.length > 0 ? (
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {newAttachments.map((att, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                        >
                          <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300 truncate font-medium">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                            </svg>
                            <span className="truncate max-w-[240px]">{att.name}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveNewAttachment(index)}
                            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-rose-600 rounded-lg transition-all cursor-pointer"
                            title="Remove attachment"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 dark:text-slate-500 italic bg-slate-50 dark:bg-slate-950 p-3 text-center rounded-xl border border-slate-200 dark:border-slate-800">No files selected yet.</p>
                  )
                ) : (
                  currentEditingTask?.attachments && currentEditingTask.attachments.length > 0 ? (
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {currentEditingTask.attachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                        >
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline truncate"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                            </svg>
                            <span className="truncate max-w-[240px] font-medium">{att.name}</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDeleteAttachment(att.id)}
                            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-rose-600 rounded-lg transition-all cursor-pointer"
                            title="Delete attachment"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 dark:text-slate-500 italic bg-slate-50 dark:bg-slate-950 p-3 text-center rounded-xl border border-slate-200 dark:border-slate-800">No attachments uploaded yet.</p>
                  )
                )}
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 mt-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isFormSubmitting}
                >
                  {isFormSubmitting ? (
                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
                  ) : modalMode === "create" ? (
                    "Create Task"
                  ) : (
                    "Save Changes"
                  )}
                </Button>
              </div>
            </form>
            )}
          </div>
        </div>
      )}

      {/* Profile Modal */}
      {isProfileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/60 backdrop-blur-sm p-4 animate-in fade-in zoom-in duration-200">
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl shadow-black/10 dark:shadow-black/80 transition-all duration-200">
            {/* Decorative Glows */}
            <div className="absolute top-0 right-0 h-48 w-48 rounded-full bg-indigo-500/5 dark:bg-indigo-500/10 blur-3xl"></div>
            <div className="absolute bottom-0 left-0 h-48 w-48 rounded-full bg-emerald-500/5 dark:bg-emerald-500/10 blur-3xl"></div>

            <div className="relative z-10">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4 mb-6">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">Profile Settings</h2>
                <button
                  onClick={() => setIsProfileModalOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-all cursor-pointer"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Profile Info Form */}
              <div className="space-y-6">
                {/* Avatar Section */}
                <div className="flex flex-col items-center gap-4">
                  <div 
                    onClick={() => document.getElementById("avatar-upload-input")?.click()}
                    className="relative group cursor-pointer"
                    title="Click to upload a custom image"
                  >
                    {user?.avatarUrl ? (
                      <Image
                        src={user.avatarUrl}
                        alt={user.name || "User Avatar"}
                        width={96}
                        height={96}
                        unoptimized
                        className="h-24 w-24 rounded-full object-cover border-2 border-slate-200 dark:border-slate-800 shadow-md transition-all group-hover:scale-105 group-hover:brightness-75"
                      />
                    ) : (
                      <div className="h-24 w-24 rounded-full bg-indigo-600/10 dark:bg-indigo-600/20 text-indigo-600 dark:text-indigo-400 border-2 border-indigo-500/20 flex items-center justify-center font-bold text-3xl shadow-md transition-all group-hover:scale-105 group-hover:brightness-90">
                        {user?.name ? user.name.charAt(0).toUpperCase() : "U"}
                      </div>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    </div>
                  </div>

                  <input
                    type="file"
                    id="avatar-upload-input"
                    className="hidden"
                    accept="image/*"
                    onChange={handleAvatarFileChange}
                  />

                  <div className="flex gap-2">
                    <button
                      onClick={() => document.getElementById("avatar-upload-input")?.click()}
                      disabled={isUploadingAvatar || isGeneratingAvatar}
                      className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:bg-slate-300 dark:active:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl transition-all shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isUploadingAvatar ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin text-slate-700 dark:text-white" />
                          Uploading...
                        </>
                      ) : (
                        <>
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                          </svg>
                          Upload Photo
                        </>
                      )}
                    </button>

                    <button
                      onClick={handleGenerateAvatar}
                      disabled={isUploadingAvatar || isGeneratingAvatar}
                      className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:bg-slate-300 dark:active:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl transition-all shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isGeneratingAvatar ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin text-slate-700 dark:text-white" />
                          Generating...
                        </>
                      ) : (
                        <>
                          <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          Unsplash Avatar
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Name Field */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Your Name
                  </label>
                  <Input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Enter your name"
                  />
                </div>

                {/* Email (Read Only) */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Email Address
                  </label>
                  <Input
                    type="email"
                    value={user?.email ?? ""}
                    readOnly
                    className="bg-slate-100/50 dark:bg-slate-950/50 text-slate-500 cursor-not-allowed"
                  />
                </div>

                {profileError && (
                  <p className="text-xs font-medium text-red-650 dark:text-red-500 bg-red-500/10 border border-red-500/20 rounded-xl p-3">
                    {profileError}
                  </p>
                )}

                {/* Action Buttons */}
                <div className="flex gap-3 justify-end border-t border-slate-200 dark:border-slate-800 pt-4 mt-6">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsProfileModalOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSaveProfile}
                    disabled={isProfileUpdating}
                  >
                    {isProfileUpdating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      "Save Changes"
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
