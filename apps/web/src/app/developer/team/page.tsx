"use client";

import { useEffect, useState, useCallback } from "react";
import {
  listTeamMembers,
  inviteTeamMember,
  updateMemberRole,
  removeMember,
  type TeamMember,
} from "@/lib/api/developer-client";
import Card from "@/components/ui/Card";
import StatusBadge from "@/components/ui/StatusBadge";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import EmptyState from "@/components/ui/EmptyState";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

const ROLES: TeamMember["role"][] = ["owner", "admin", "developer", "viewer"];

function roleColor(role: TeamMember["role"]): string {
  switch (role) {
    case "owner": return "text-amber-400";
    case "admin": return "text-indigo-400";
    case "developer": return "text-cyan-400";
    case "viewer": return "text-slate-400";
  }
}

export default function TeamPage() {
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<TeamMember["role"]>("developer");
  const [inviting, setInviting] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    listTeamMembers().then((res) => {
      if (res.available && res.data) {
        setMembers(res.data);
        setUnavailable(null);
      } else {
        setUnavailable(res.reason ?? "Unknown error");
      }
      setLoading(false);
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleInvite = async () => {
    if (!inviteEmail.trim()) return;
    setInviting(true);
    await inviteTeamMember(inviteEmail.trim(), inviteRole);
    setInviting(false);
    setInviteEmail("");
    setShowInvite(false);
    load();
  };

  const handleRoleChange = async (id: string, role: TeamMember["role"]) => {
    await updateMemberRole(id, role);
    load();
  };

  const handleRemove = async (id: string) => {
    await removeMember(id);
    load();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Team</h1>
          <p className="text-slate-400 text-sm mt-1">Manage team members and their access roles.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowInvite(true)}
          className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-accent-primary hover:bg-accent-primary/80 transition-colors focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
        >
          Invite Member
        </button>
      </div>

      {/* Invite form */}
      {showInvite && (
        <Card>
          <p className="text-white text-sm font-medium mb-3">Invite Team Member</p>
          <div className="flex gap-3 flex-wrap">
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="flex-1 min-w-[200px] bg-white/[0.04] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
              onKeyDown={(e) => e.key === "Enter" && handleInvite()}
              autoFocus
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as TeamMember["role"])}
              className="bg-white/[0.04] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
            >
              {ROLES.filter((r) => r !== "owner").map((r) => (
                <option key={r} value={r} className="bg-[#0a0e1a]">{r}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleInvite}
              disabled={inviting || !inviteEmail.trim()}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-accent-primary hover:bg-accent-primary/80 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
            >
              {inviting ? "Inviting..." : "Send Invite"}
            </button>
            <button
              type="button"
              onClick={() => { setShowInvite(false); setInviteEmail(""); }}
              className="px-4 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-white/[0.04] transition-colors focus:outline-none"
            >
              Cancel
            </button>
          </div>
        </Card>
      )}

      {loading && <SkeletonLoader variant="table-row" count={4} />}

      {!loading && unavailable && (
        <ServiceUnavailable
          service="Team API"
          endpoint="/api/developer/team"
          description={unavailable}
        />
      )}

      {!loading && members && members.length === 0 && (
        <EmptyState
          title="No team members"
          description="Invite your team to collaborate on Morphaze projects."
          action={{ label: "Invite Member", onClick: () => setShowInvite(true) }}
        />
      )}

      {!loading && members && members.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-white/[0.06]">
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Member</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Email</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Role</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Last Active</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {members.map((member) => (
                <tr key={member.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-white/[0.06] border border-white/[0.08] flex items-center justify-center text-xs text-slate-400 font-medium">
                        {member.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-sm text-white">{member.name}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-sm text-slate-400">{member.email}</td>
                  <td className="py-3 px-4">
                    {member.role === "owner" ? (
                      <span className={`text-xs font-medium ${roleColor(member.role)}`}>{member.role}</span>
                    ) : (
                      <select
                        value={member.role}
                        onChange={(e) => handleRoleChange(member.id, e.target.value as TeamMember["role"])}
                        className={`bg-transparent text-xs font-medium ${roleColor(member.role)} focus:outline-none cursor-pointer`}
                      >
                        {ROLES.filter((r) => r !== "owner").map((r) => (
                          <option key={r} value={r} className="bg-[#0a0e1a] text-white">{r}</option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="py-3 px-4 text-sm text-slate-500">
                    {member.lastActiveAt ? new Date(member.lastActiveAt).toLocaleDateString() : "Never"}
                  </td>
                  <td className="py-3 px-4">
                    {member.role !== "owner" && (
                      <button
                        type="button"
                        onClick={() => handleRemove(member.id)}
                        className="text-xs text-red-400 hover:text-red-300 transition-colors focus:outline-none"
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
