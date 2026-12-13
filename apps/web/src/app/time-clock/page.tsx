
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "../../lib/supabase";
import Sidebar from "../../components/Sidebar";

type Membership = {
  id: string;
  company_id: string;
  user_id: string;
  role: string;
  profiles: { full_name: string | null } | null;
  companies: { name: string; slug: string } | null;
};

type Job = {
  id: string;
  company_id: string;
  building_id: string;
  job_number: string;
  title: string;
  status: string;
  buildings: {
    building_ref: string;
    name: string;
  } | null;
};

type JobAssignment = {
  job_id: string;
  user_id: string;
};

type WorkSession = {
  id: string;
  company_id: string;
  building_id: string;
  job_id: string | null;
  membership_id: string;
  started_at: string;
  ended_at: string | null;
  start_latitude: number | null;
  start_longitude: number | null;
};

type Coordinates = {
  latitude: number;
  longitude: number;
  accuracy: number;
};

const managerRoles = ["owner", "admin", "manager", "supervisor"];

function formatDateTime(value: string) {
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatElapsed(startedAt: string) {
  const elapsed = Math.max(
    0,
    Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000)
  );

  const hours = Math.floor(elapsed / 3600);
  const minutes = Math.floor((elapsed % 3600) / 60);
  const seconds = elapsed % 60;

  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function getLocation(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("This browser does not support GPS location."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(
            new Error(
              "Location permission was denied. Allow location access in your browser settings."
            )
          );
        } else if (error.code === error.TIMEOUT) {
          reject(
            new Error(
              "GPS location timed out. Your clock-out was saved without final GPS coordinates."
            )
          );
        } else {
          reject(
            new Error(
              "Your location could not be determined. Your clock-out was saved without final GPS coordinates."
            )
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0,
      }
    );
  });
}

export default function TimeClockPage() {
  const supabase = useMemo(() => createClient(), []);

  const [workspaces, setWorkspaces] = useState<Membership[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [currentUserId, setCurrentUserId] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [assignments, setAssignments] = useState<JobAssignment[]>([]);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [activeSession, setActiveSession] = useState<WorkSession | null>(null);
  const [managerSessions, setManagerSessions] = useState<any[]>([]);
const [overrideReasons, setOverrideReasons] = useState<Record<string, string>>({});
const [overridingSessionId, setOverridingSessionId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [clockingIn, setClockingIn] = useState(false);
  const [clockingOut, setClockingOut] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [trackingStatus, setTrackingStatus] = useState("Not tracking");
  const [elapsed, setElapsed] = useState("00:00:00");

  const watchId = useRef<number | null>(null);
  const lastLocationSaved = useRef(0);

  const activeMembership = workspaces.find(
    (membership) => membership.company_id === companyId
  );

  const companyName =
    activeMembership?.companies?.name ?? "Your company";

  const isManager = managerRoles.includes(
    (activeMembership?.role ?? "").toLowerCase()
  );

  const assignedJobIds = useMemo(() => {
    return new Set(
      assignments
        .filter((assignment) => assignment.user_id === currentUserId)
        .map((assignment) => assignment.job_id)
    );
  }, [assignments, currentUserId]);

  const availableJobs = useMemo(() => {
    return jobs.filter((job) => {
      const activeStatus = ![
        "completed",
        "invoiced",
        "cancelled",
      ].includes(job.status);

      return activeStatus && (isManager || assignedJobIds.has(job.id));
    });
  }, [jobs, isManager, assignedJobIds]);

  const selectedJob = availableJobs.find(
    (job) => job.id === selectedJobId
  );

  const activeJob = jobs.find(
    (job) => job.id === activeSession?.job_id
  );

  const loadWorkspace = useCallback(async () => {
    if (!companyId || !activeMembership) return;

    setLoading(true);
    setError("");

    const [jobResult, assignmentResult, sessionResult, managerSessionResult] =
      await Promise.all([
        supabase
          .from("jobs")
          .select(
            "id,company_id,building_id,job_number,title,status,buildings(building_ref,name)"
          )
          .eq("company_id", companyId)
          .order("created_at", { ascending: false }),

        supabase
          .from("job_assignments")
          .select("job_id,user_id")
          .eq("company_id", companyId),

             supabase
          .from("work_sessions")
          .select(
            "id,company_id,building_id,job_id,membership_id,started_at,ended_at,start_latitude,start_longitude"
          )
          .eq("company_id", companyId)
          .eq("membership_id", activeMembership.id)
          .is("ended_at", null)
          .maybeSingle(),
                  supabase
          .from("work_sessions")
          .select(
            "id,company_id,building_id,job_id,membership_id,started_at,ended_at,start_latitude,start_longitude"
          )
          .eq("company_id", companyId)
          .is("ended_at", null)
          .order("started_at", { ascending: true }),
      ]);

    if (jobResult.error) {
      setError(`Could not load jobs: ${jobResult.error.message}`);
      setJobs([]);
    } else {
      setJobs((jobResult.data ?? []) as unknown as Job[]);
    }

    if (assignmentResult.error) {
      setError(
        `Could not load job assignments: ${assignmentResult.error.message}`
      );
      setAssignments([]);
    } else {
      setAssignments(
        (assignmentResult.data ?? []) as JobAssignment[]
      );
    }

    if (sessionResult.error) {
      setError(
        `Could not check your active work session: ${sessionResult.error.message}`
      );
      setActiveSession(null);
    } else {
      setActiveSession(
        (sessionResult.data ?? null) as WorkSession | null
      );
    }
    if (isManager) {
      if (managerSessionResult.error) {
        setError(
          `Could not load company work sessions: ${managerSessionResult.error.message}`
        );
        setManagerSessions([]);
      } else {
        setManagerSessions(managerSessionResult.data ?? []);
      }
    } else {
      setManagerSessions([]);
    }
    setLoading(false);
  }, [companyId, activeMembership, supabase, isManager]);

  useEffect(() => {
    async function loadMemberships() {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        window.location.href = "/auth";
        return;
      }

      setCurrentUserId(user.id);

      const { data, error: membershipError } = await supabase
        .from("company_memberships")
        .select(
          "id,company_id,user_id,role,profiles(full_name),companies(name,slug)"
        )
        .eq("user_id", user.id)
        .eq("active", true);

      if (membershipError) {
        setError(membershipError.message);
        setLoading(false);
        return;
      }

      const rows = (data ?? []) as unknown as Membership[];

      if (rows.length === 0) {
        setError("You do not have an active company workspace.");
        setLoading(false);
        return;
      }

      setWorkspaces(rows);
      setCompanyId(rows[0].company_id);
    }

    void loadMemberships();
  }, [supabase]);

  useEffect(() => {
    if (companyId && activeMembership) {
      void loadWorkspace();
    }
  }, [companyId, activeMembership, loadWorkspace]);

  useEffect(() => {
    if (!activeSession) {
      setElapsed("00:00:00");
      return;
    }

    const updateElapsed = () => {
      setElapsed(formatElapsed(activeSession.started_at));
    };

    updateElapsed();

    const interval = window.setInterval(updateElapsed, 1000);

    return () => window.clearInterval(interval);
  }, [activeSession]);

  useEffect(() => {
    if (!activeSession) {
      setTrackingStatus("Not tracking");
      return;
    }

    if (!navigator.geolocation) {
      setTrackingStatus("GPS unavailable");
      return;
    }

    let disposed = false;

    setTrackingStatus("Starting GPS...");

    watchId.current = navigator.geolocation.watchPosition(
      async (position) => {
        if (disposed) return;

        setTrackingStatus("GPS active");

        const now = Date.now();

        if (now - lastLocationSaved.current < 60000) return;

        lastLocationSaved.current = now;

        const { error: locationError } = await supabase
          .from("work_session_locations")
          .insert({
            company_id: activeSession.company_id,
            work_session_id: activeSession.id,
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy_meters: position.coords.accuracy,
            captured_at: new Date(position.timestamp).toISOString(),
          });

        if (locationError && !disposed) {
          setTrackingStatus("GPS active — location save failed");
        }
      },
      (locationError) => {
        if (disposed) return;

        if (locationError.code === locationError.PERMISSION_DENIED) {
          setTrackingStatus("Location permission denied");
        } else {
          setTrackingStatus("GPS signal unavailable");
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 15000,
        timeout: 30000,
      }
    );

    return () => {
      disposed = true;

      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
    };
  }, [activeSession, supabase]);

  async function clockIn() {
    if (!activeMembership || !companyId) {
      setError("Please select a company workspace.");
      return;
    }

    if (!selectedJob) {
      setError("Please select a job before clocking in.");
      return;
    }

    setClockingIn(true);
    setError("");
    setMessage("");

    try {
      const coordinates = await getLocation();

      const { data, error: insertError } = await supabase
        .from("work_sessions")
        .insert({
          company_id: companyId,
          building_id: selectedJob.building_id,
          job_id: selectedJob.id,
          membership_id: activeMembership.id,
          started_at: new Date().toISOString(),
          start_latitude: coordinates.latitude,
          start_longitude: coordinates.longitude,
        })
       .select(`
  id,
  company_id,
  building_id,
  job_id,
  membership_id,
  started_at,
  ended_at,
  start_latitude,
  start_longitude,
  company_memberships(profiles(full_name)),
  jobs(job_number,title,buildings(building_ref,name))
`)
        .single();

      if (insertError) {
        if (insertError.code === "23505") {
          throw new Error(
            "You already have an active work session. Refresh the page."
          );
        }

        throw new Error(insertError.message);
      }

      setActiveSession(data as WorkSession);
      lastLocationSaved.current = Date.now();
      setMessage(`Clocked in successfully to ${selectedJob.job_number}.`);
      setSelectedJobId("");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not clock in. Please try again."
      );
    } finally {
      setClockingIn(false);
    }
  }


async function clockOut() {
  if (!activeSession || !activeMembership) return;

  setClockingOut(true);
  setError("");
  setMessage("");

  try {
    // Obtain a fresh GPS reading.
    const finalCoordinates = await getLocation();

    // Require GPS accuracy of 50 metres or better.
    if (finalCoordinates.accuracy > 50) {
      throw new Error(
        `Your GPS accuracy is ${Math.round(
          finalCoordinates.accuracy
        )} metres. You need accuracy of 50 metres or better to clock out. Please wait for a better GPS signal and try again.`
      );
    }

    // Supabase independently verifies the geofence.
    const { data, error: updateError } = await supabase
      .from("work_sessions")
      .update({
        ended_at: new Date().toISOString(),
        end_latitude: finalCoordinates.latitude,
        end_longitude: finalCoordinates.longitude,
        end_accuracy_meters: finalCoordinates.accuracy,
        clock_out_method: "geofence",
        clocked_out_by: currentUserId,
        clock_out_override_reason: null,
      })
      .eq("id", activeSession.id)
      .eq("membership_id", activeMembership.id)
      .is("ended_at", null)
      .select("id");

    if (updateError) {
      throw new Error(updateError.message);
    }

    if (!data || data.length === 0) {
      throw new Error(
        "The work session could not be updated. Please refresh and check its status."
      );
    }

    setActiveSession(null);
    setTrackingStatus("Not tracking");

    setMessage(
      `Successfully clocked out. Final GPS accuracy: ${Math.round(
        finalCoordinates.accuracy
      )} metres.`
    );

    await loadWorkspace();
  } catch (caught) {
    setError(
      caught instanceof Error
        ? caught.message
        : "Could not clock out. Please try again."
    );
  } finally {
    setClockingOut(false);
  }
}
async function managerClockOut(sessionId: string) {
  const reason = (overrideReasons[sessionId] ?? "").trim();

  if (reason.length < 5) {
    setError("Please enter a reason of at least 5 characters.");
    return;
  }

  if (reason.length > 1000) {
    setError("The override reason cannot exceed 1000 characters.");
    return;
  }

  setOverridingSessionId(sessionId);
  setError("");
  setMessage("");

  try {
    const { data, error: updateError } = await supabase
      .from("work_sessions")
      .update({
        ended_at: new Date().toISOString(),
        clock_out_method: "manager_override",
        clocked_out_by: currentUserId,
        clock_out_override_reason: reason,
      })
      .eq("id", sessionId)
      .eq("company_id", companyId)
      .is("ended_at", null)
      .select("id");

    if (updateError) {
      throw new Error(updateError.message);
    }

    if (!data || data.length === 0) {
      throw new Error(
        "The work session could not be updated. It may already have ended."
      );
    }

    setOverrideReasons((current) => ({
      ...current,
      [sessionId]: "",
    }));

    setMessage("The employee has been clocked out successfully.");

    await loadWorkspace();
  } catch (caught) {
    setError(
      caught instanceof Error
        ? caught.message
        : "Could not remotely clock out the employee."
    );
  } finally {
    setOverridingSessionId(null);
  }
}
  return (
    <div style={styles.app}>
      <Sidebar />

      <main style={styles.main}>
        <header style={styles.topbar}>
          <div>
            <div style={styles.breadcrumb}>Workspace / Time Clock</div>
            <div style={styles.topCompany}>{companyName}</div>
          </div>

          <span style={styles.workspaceStatus}>● Workspace active</span>
        </header>

        <div style={styles.content}>
          <div style={styles.heading}>
            <div>
              <div style={styles.eyebrow}>EMPLOYEE TIME MANAGEMENT</div>
              <h1 style={styles.title}>Time Clock</h1>
              <p style={styles.subtitle}>
                Record working hours and job-site location.
              </p>
            </div>
          </div>

          {workspaces.length > 1 && (
            <section style={styles.panel}>
              <label style={styles.label}>Company workspace</label>
              <select
                value={companyId}
                disabled={!!activeSession}
                onChange={(event) => {
                  setCompanyId(event.target.value);
                  setSelectedJobId("");
                  setError("");
                  setMessage("");
                }}
                style={styles.input}
              >
                {workspaces.map((workspace) => (
                  <option
                    key={workspace.company_id}
                    value={workspace.company_id}
                  >
                    {workspace.companies?.name ?? "Company"}
                  </option>
                ))}
              </select>
              {activeSession && (
                <p style={styles.helpText}>
                  Clock out before changing workspaces.
                </p>
              )}
            </section>
          )}

          {error && <div style={styles.error}>{error}</div>}
          {message && <div style={styles.success}>{message}</div>}

          {loading ? (
            <section style={styles.panel}>
              <p style={styles.subtitle}>Loading your time clock...</p>
            </section>
          ) : activeSession ? (
            <section style={styles.activePanel}>
              <div style={styles.activeHeader}>
                <div>
                  <span style={styles.activeBadge}>● CLOCKED IN</span>
                  <h2 style={styles.activeTitle}>Your work session</h2>
                  <p style={styles.activeSubtitle}>
                    Your working time is currently being recorded.
                  </p>
                </div>

                <div style={styles.timer}>{elapsed}</div>
              </div>

              <div style={styles.sessionDetails}>
                <div style={styles.detail}>
                  <span style={styles.detailLabel}>Job</span>
                  <strong>
                    {activeJob
                      ? `${activeJob.job_number} — ${activeJob.title}`
                      : "Job details unavailable"}
                  </strong>
                </div>

                <div style={styles.detail}>
                  <span style={styles.detailLabel}>Building</span>
                  <strong>
                    {activeJob?.buildings
                      ? `${activeJob.buildings.building_ref} — ${activeJob.buildings.name}`
                      : "Building details unavailable"}
                  </strong>
                </div>

                <div style={styles.detail}>
                  <span style={styles.detailLabel}>Clock-in time</span>
                  <strong>{formatDateTime(activeSession.started_at)}</strong>
                </div>

                <div style={styles.detail}>
                  <span style={styles.detailLabel}>Location tracking</span>
                  <strong style={styles.tracking}>
                    <span style={styles.trackingDot} />
                    {trackingStatus}
                  </strong>
                </div>
              </div>

              <div style={styles.locationNotice}>
                <strong>GPS tracking is active during this session.</strong>
                <span>
                  Location updates are recorded periodically while this
                  page remains open and location access is available.
                </span>
              </div>

              <button
                type="button"
                disabled={clockingOut}
                onClick={clockOut}
                style={styles.clockOutButton}
              >
                {clockingOut ? "Clocking out..." : "Clock Out"}
              </button>
            </section>
          ) : (
            <section style={styles.panel}>
              <div style={styles.clockInHeader}>
                <div>
                  <h2 style={styles.panelTitle}>Start your workday</h2>
                  <p style={styles.panelSubtitle}>
                    Select the job you are working on, then clock in.
                  </p>
                </div>

                <div style={styles.notClockedBadge}>Not clocked in</div>
              </div>

              <div style={styles.formSection}>
                <label style={styles.label}>Select job</label>

                <select
                  value={selectedJobId}
                  onChange={(event) =>
                    setSelectedJobId(event.target.value)
                  }
                  style={styles.input}
                >
                  <option value="">Choose a job...</option>
                  {availableJobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.job_number} — {job.title}
                      {job.buildings ? ` (${job.buildings.name})` : ""}
                    </option>
                  ))}
                </select>

                {availableJobs.length === 0 && (
                  <div style={styles.empty}>
                    <strong>No available jobs found.</strong>
                    <p>
                      {isManager
                        ? "There are no active jobs in this company."
                        : "You have no active jobs assigned to you. Ask your manager to assign you to a job."}
                    </p>
                  </div>
                )}
              </div>

              {selectedJob && (
                <div style={styles.selectedJob}>
                  <div style={styles.selectedJobTitle}>Selected job</div>
                  <strong>
                    {selectedJob.job_number} — {selectedJob.title}
                  </strong>
                  <span>
                    {selectedJob.buildings
                      ? `${selectedJob.buildings.building_ref} — ${selectedJob.buildings.name}`
                      : "Building details unavailable"}
                  </span>
                </div>
              )}

              <div style={styles.locationNotice}>
                <strong>Location permission is required to clock in.</strong>
                <span>
                  RoofCore will record your starting location and periodic
                  location updates while you are clocked in.
                </span>
              </div>

              <button
                type="button"
                disabled={!selectedJob || clockingIn}
                onClick={clockIn}
                style={{
                  ...styles.clockInButton,
                  opacity: !selectedJob || clockingIn ? 0.55 : 1,
                  cursor:
                    !selectedJob || clockingIn ? "not-allowed" : "pointer",
                }}
              >
                {clockingIn ? "Getting location..." : "Clock In"}
              </button>
            </section>
          )}
          {isManager && (
            <section style={styles.panel}>
              <div style={styles.clockInHeader}>
                <div>
                  <h2 style={styles.panelTitle}>Company Active Sessions</h2>
                  <p style={styles.panelSubtitle}>
                    View and remotely clock out employees currently working.
                  </p>
                </div>

                <div style={styles.notClockedBadge}>
                  {managerSessions.length} active
                </div>
              </div>

              {managerSessions.length === 0 ? (
                <div style={styles.empty}>
                  No employees are currently clocked in.
                </div>
              ) : (
                <div style={{ display: "grid", gap: 14, marginTop: 20 }}>
                  {managerSessions.map((session) => {
                    const employeeName =
                      session.company_memberships?.profiles?.full_name ??
                      "Unknown employee";

                    const job = session.jobs;

                    return (
                      <div
                        key={session.id}
                        style={{
                          border: "1px solid #e3e8ee",
                          borderRadius: 9,
                          padding: 16,
                          display: "grid",
                          gap: 10,
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: 14 }}>
                            {employeeName}
                          </strong>

                          <div style={styles.helpText}>
                            {job
                              ? `${job.job_number} — ${job.title}`
                              : "Job details unavailable"}
                          </div>

                          <div style={styles.helpText}>
                            {job?.buildings
                              ? `${job.buildings.building_ref} — ${job.buildings.name}`
                              : "Building details unavailable"}
                          </div>

                          <div style={styles.helpText}>
                            Clocked in: {formatDateTime(session.started_at)}
                          </div>
                        </div>

                        <label style={styles.label}>
                          Reason for remote clock-out
                        </label>

                        <textarea
                          value={overrideReasons[session.id] ?? ""}
                          onChange={(event) =>
                            setOverrideReasons((current) => ({
                              ...current,
                              [session.id]: event.target.value,
                            }))
                          }
                          placeholder="Enter why this employee is being clocked out remotely..."
                          maxLength={1000}
                          rows={3}
                          style={{
                            ...styles.input,
                            resize: "vertical",
                            fontFamily: "inherit",
                          }}
                        />
<div style={{ fontSize: 11, color: "#b42318" }}>
  Reason length: {(overrideReasons[session.id] ?? "").trim().length}
  {" | "}
  Processing: {String(overridingSessionId === session.id)}
</div>
                        <button
                          type="button"
                          disabled={
                            overridingSessionId === session.id ||
                            (overrideReasons[session.id] ?? "").trim().length < 5
                          }
                          onClick={() => managerClockOut(session.id)}
                          style={{
                            ...styles.clockOutButton,
                            marginTop: 0,
                            opacity:
                              overridingSessionId === session.id ||
                              (overrideReasons[session.id] ?? "").trim().length < 5
                                ? 0.55
                                : 1,
                          }}
                        >
                          {overridingSessionId === session.id
                            ? "Clocking out..."
                            : "Remote Clock Out"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
          <section style={styles.infoPanel}>
            <h3 style={styles.infoTitle}>How location tracking works</h3>
            <ul style={styles.infoList}>
              <li>Location permission is requested when you clock in.</li>
              <li>Your starting and ending GPS coordinates are recorded.</li>
              <li>Location points are saved periodically during the session.</li>
              <li>Tracking stops when you clock out or leave this page.</li>
              <li>Company managers can review authorized work-session records.</li>
            </ul>
          </section>

          <footer style={styles.footer}>
            ROOFCORE CRM · ROOFING OPERATIONS MANAGEMENT
          </footer>
        </div>
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  app: {
    minHeight: "100vh",
    display: "flex",
    background: "#f4f6f9",
    color: "#182b40",
    fontFamily: "Inter, system-ui, sans-serif",
  },
  main: { flex: 1, minWidth: 0 },
  topbar: {
    minHeight: 70,
    padding: "15px 35px",
    background: "#fff",
    borderBottom: "1px solid #e3e8ee",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  breadcrumb: { color: "#8190a0", fontSize: 11 },
  topCompany: { fontSize: 13, fontWeight: 700, marginTop: 4 },
  workspaceStatus: {
    fontSize: 11,
    color: "#18794e",
    background: "#eaf6ef",
    padding: "8px 11px",
    borderRadius: 20,
    whiteSpace: "nowrap",
  },
  content: {
    maxWidth: 1050,
    margin: "0 auto",
    padding: "35px 35px 20px",
  },
  heading: {
    display: "flex",
    justifyContent: "space-between",
    marginBottom: 25,
  },
  eyebrow: {
    fontSize: 10,
    color: "#23845d",
    fontWeight: 800,
    letterSpacing: 1.7,
  },
  title: { fontSize: 28, margin: "7px 0", letterSpacing: -0.8 },
  subtitle: { fontSize: 13, color: "#788797", margin: 0 },
  panel: {
    background: "#fff",
    border: "1px solid #e3e8ee",
    borderRadius: 12,
    padding: 24,
    marginBottom: 18,
  },
  panelTitle: { fontSize: 17, fontWeight: 750, margin: 0 },
  panelSubtitle: { fontSize: 12, color: "#8190a0", marginTop: 6 },
  clockInHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 15,
    flexWrap: "wrap",
  },
  notClockedBadge: {
    background: "#f1f3f5",
    color: "#667788",
    borderRadius: 20,
    padding: "8px 12px",
    fontSize: 11,
    fontWeight: 700,
  },
  formSection: { marginTop: 28 },
  label: {
    display: "block",
    fontSize: 11,
    fontWeight: 700,
    color: "#536477",
    marginBottom: 7,
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    padding: "12px 13px",
    border: "1px solid #dce3e9",
    borderRadius: 7,
    fontSize: 13,
    background: "#fff",
    color: "#182b40",
  },
  helpText: { fontSize: 10, color: "#8190a0", marginTop: 6 },
  selectedJob: {
    display: "grid",
    gap: 6,
    marginTop: 18,
    padding: 15,
    background: "#f4f8f6",
    border: "1px solid #dcece3",
    borderRadius: 8,
    fontSize: 12,
  },
  selectedJobTitle: {
    fontSize: 10,
    color: "#23845d",
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  locationNotice: {
    display: "grid",
    gap: 5,
    marginTop: 22,
    padding: 14,
    background: "#f4f6f9",
    borderRadius: 8,
    fontSize: 11,
    color: "#536477",
    lineHeight: 1.6,
  },
  clockInButton: {
    width: "100%",
    marginTop: 20,
    padding: 15,
    background: "#176b4d",
    color: "#fff",
    border: 0,
    borderRadius: 8,
    fontSize: 14,
    fontWeight: 800,
    cursor: "pointer",
  },
  activePanel: {
    background: "#fff",
    border: "1px solid #cfe5d8",
    borderRadius: 12,
    padding: 24,
    marginBottom: 18,
  },
  activeHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 20,
  },
  activeBadge: {
    display: "inline-block",
    color: "#18794e",
    background: "#eaf6ef",
    borderRadius: 20,
    padding: "7px 10px",
    fontSize: 10,
    fontWeight: 800,
  },
  activeTitle: { fontSize: 19, margin: "12px 0 5px" },
  activeSubtitle: { fontSize: 12, color: "#8190a0", margin: 0 },
  timer: {
    fontSize: 32,
    fontWeight: 800,
    color: "#176b4d",
    fontVariantNumeric: "tabular-nums",
  },
  sessionDetails: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
    gap: 18,
    marginTop: 25,
    padding: "20px 0",
    borderTop: "1px solid #edf0f3",
    borderBottom: "1px solid #edf0f3",
  },
  detail: { display: "grid", gap: 6, minWidth: 0 },
  detailLabel: {
    fontSize: 10,
    color: "#8190a0",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    fontWeight: 700,
  },
  tracking: {
    display: "flex",
    alignItems: "center",
    gap: 7,
    color: "#18794e",
  },
  trackingDot: {
    width: 8,
    height: 8,
    background: "#23845d",
    borderRadius: "50%",
  },
  clockOutButton: {
    width: "100%",
    marginTop: 20,
    padding: 15,
    background: "#b42318",
    color: "#fff",
    border: 0,
    borderRadius: 8,
    fontSize: 14,
    fontWeight: 800,
    cursor: "pointer",
  },
  infoPanel: {
    background: "#fff",
    border: "1px solid #e3e8ee",
    borderRadius: 12,
    padding: 22,
    marginBottom: 18,
  },
  infoTitle: { fontSize: 13, margin: "0 0 12px" },
  infoList: {
    paddingLeft: 19,
    margin: 0,
    color: "#68798a",
    fontSize: 11,
    lineHeight: 2,
  },
  empty: {
    marginTop: 15,
    padding: 16,
    background: "#f8f9fb",
    borderRadius: 8,
    color: "#536477",
    fontSize: 12,
  },
  error: {
    background: "#fff0ef",
    color: "#b42318",
    padding: 13,
    borderRadius: 8,
    marginBottom: 18,
    fontSize: 12,
  },
  success: {
    background: "#eaf6ef",
    color: "#18794e",
    padding: 13,
    borderRadius: 8,
    marginBottom: 18,
    fontSize: 12,
    lineHeight: 1.6,
  },
  footer: {
    textAlign: "center",
    color: "#9aa6b2",
    fontSize: 9,
    letterSpacing: 1,
    padding: "20px 0",
  },
};
