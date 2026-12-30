import React, { useLayoutEffect, useRef, useState } from "react";
import { Upload, Trash2, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import type { AgencyGroupResource } from "./types";
import { resourceFileSchema, sanitizeFileName } from "./agencyGroupSchema";

interface Props {
  groupId: string;
  resources: AgencyGroupResource[];
  ownOrgId: string;
  canManageResources: boolean;
  onChange: (reason?: "denied") => void;
}

const BUCKET = "agency-group-resources";

function isDenied(error: unknown) {
  const e = error as { status?: number; statusCode?: string; code?: string };
  return e?.code === "42501" || [e?.status, e?.statusCode].some(status => [401, 403, 404].includes(Number(status)));
}

function useGroupDownload({ groupId, ownOrgId, onChange, resources }: Props) {
  const { toast } = useToast();
  const sequence = useRef(0);
  useLayoutEffect(() => {
    const cancel = () => { sequence.current++; };
    window.addEventListener("blur", cancel);
    window.addEventListener("offline", cancel);
    document.addEventListener("visibilitychange", cancel);
    return () => {
      cancel();
      window.removeEventListener("blur", cancel);
      window.removeEventListener("offline", cancel);
      document.removeEventListener("visibilitychange", cancel);
    };
  }, [groupId, ownOrgId, resources]);

  async function activeMembership() {
    const { data, error } = await supabase.from("agency_group_members").select("id")
      .eq("organization_id", ownOrgId).eq("agency_group_id", groupId).eq("status", "active")
      .maybeSingle();
    if (error) throw error;
    return data?.id;
  }

  return async (resource: AgencyGroupResource) => {
    const id = ++sequence.current;
    const stale = () => id !== sequence.current || document.hidden || !navigator.onLine;
    try {
      if (stale()) return;
      const member = await activeMembership();
      if (stale()) return;
      if (!member || resource.agency_group_id !== groupId) return onChange();
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(resource.file_url, 60);
      if (stale()) return;
      if (error || !data?.signedUrl) throw error;
      // A signed link may arrive after removal. Never open it on a stale grant.
      const current = await activeMembership();
      if (stale()) return;
      if (current !== member) return onChange();
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      if (stale()) return;
      if (isDenied(error)) return onChange("denied");
      toast({ title: "Couldn't download this file. Please retry.", variant: "destructive" });
    }
  };
}

const AgencyGroupResourceList: React.FC<Props> = (props) => {
  const { groupId, resources, ownOrgId, canManageResources, onChange } = props;
  const onDownload = useGroupDownload(props);
  const { user } = useAuth();
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);

  const onUpload = async (file: File) => {
    if (!canManageResources) return;
    if (!user?.id) return;

    const parsed = resourceFileSchema.safeParse({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!parsed.success) {
      toast({
        title: "Upload blocked",
        description: parsed.error.errors[0]?.message ?? "File not allowed",
        variant: "destructive",
      });
      return;
    }

    const safeName = sanitizeFileName(file.name);
    const randomId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2);
    const path = `${groupId}/${Date.now()}-${randomId}-${safeName}`;

    setUploading(true);
    const { error: uploadErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });
    if (uploadErr) {
      setUploading(false);
      toast({ title: "Upload failed", description: uploadErr.message, variant: "destructive" });
      return;
    }

    const { error: insertErr } = await supabase.from("agency_group_resources").insert({
      agency_group_id: groupId,
      uploaded_by_org_id: ownOrgId,
      uploaded_by_user_id: user.id,
      title: safeName,
      resource_type: "document",
      file_url: path,
      file_name: safeName,
      file_size_bytes: file.size,
    });
    if (insertErr) {
      // Best-effort cleanup of the just-uploaded object so we don't leave an
      // orphaned blob in the bucket if the DB row was rejected (e.g. by RLS).
      await supabase.storage.from(BUCKET).remove([path]);
      setUploading(false);
      toast({
        title: "Failed to record resource",
        description: insertErr.message,
        variant: "destructive",
      });
      return;
    }

    setUploading(false);
    toast({ title: "Resource uploaded" });
    onChange();
  };

  const onDelete = async (r: AgencyGroupResource) => {
    if (!canManageResources) return;
    if (!confirm(`Delete "${r.title}"?`)) return;

    // DB row first, scoped by id; if RLS rejects, the storage object stays
    // intact. Only remove the storage object after the row is gone, so we
    // can never leave a visible row pointing to a missing file.
    const { error: dbErr } = await supabase
      .from("agency_group_resources")
      .delete()
      .eq("id", r.id);
    if (dbErr) {
      toast({ title: "Delete failed", description: dbErr.message, variant: "destructive" });
      return;
    }

    const { error: storageErr } = await supabase.storage.from(BUCKET).remove([r.file_url]);
    if (storageErr) {
      // DB row is gone; don't resurrect it. Warn instead.
      toast({
        title: "Resource removed, file cleanup failed",
        description: storageErr.message,
        variant: "destructive",
      });
    } else {
      toast({ title: "Resource deleted" });
    }
    onChange();
  };

  return (
    <div className="rounded-2xl bg-card border border-border p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold">Shared Resources</h3>
        {canManageResources && (
          <label className="h-9 px-3 rounded-lg text-sm font-semibold bg-primary text-primary-foreground hover:opacity-90 inline-flex items-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4" />
            {uploading ? "Uploading..." : "Upload"}
            <input
              type="file"
              className="hidden"
              disabled={uploading}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.currentTarget.value = ""; }}
            />
          </label>
        )}
      </div>
      {!canManageResources && (
        <p className="text-xs text-muted-foreground mb-3">
          Resources are uploaded by the master agency.
        </p>
      )}
      {resources.length === 0 ? (
        <p className="text-sm text-muted-foreground">No resources yet.</p>
      ) : (
        <ul className="space-y-2">
          {resources.map((r) => {
            const isOwn = r.uploaded_by_org_id === ownOrgId;
            return (
              <li key={r.id} className="flex items-center gap-3 p-3 rounded-lg bg-accent/40">
                <FileText className="w-4 h-4 text-muted-foreground" />
                <div className="flex-1 min-w-0">
                  <button onClick={() => onDownload(r)} className="text-sm font-medium hover:underline truncate block text-left">
                    {r.title}
                  </button>
                  <p className="text-xs text-muted-foreground">
                    {isOwn ? "Uploaded by your org" : `Uploaded by ${r.organizations?.name ?? "another member"}`}
                  </p>
                </div>
                {canManageResources && isOwn && (
                  <button onClick={() => onDelete(r)} className="text-muted-foreground hover:text-destructive" title="Delete">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default AgencyGroupResourceList;
