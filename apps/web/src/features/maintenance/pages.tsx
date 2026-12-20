import { Link, useParams } from "react-router-dom";
import { PageHeader } from "@/components/shared/display";
import { useAccount } from "@/features/auth/hooks";
import type { FeaturePage } from "./types";
import { Action, Workspace } from "./Workspace";
type Item = { id: string; name: string };
type Work = {
  equipment: (Item & { status: string; typeId: string })[];
  mechanics: Item[];
  rules: { id: string; description: string; type: { name: string } }[];
  alerts: {
    id: string;
    equipment: Item;
    rule: { description: string };
    dueHours: string;
  }[];
  faults: { id: string; equipment: Item; reason: string }[];
  tasks: {
    id: string;
    status: string;
    equipment: Item & { engineHours: string; typeId: string };
    mechanic: string;
    notes: string;
    parts: string[];
    reason: string;
  }[];
};
export function ReportFault() {
  return (
    <Workspace<Work> path="maintenance/work">
      {(d) => (
        <Action
          path="breakdowns"
          title="Report breakdown"
          fields={[
            [
              "equipmentId",
              "Equipment",
              d.equipment.filter((e) => e.status !== "BREAKDOWN"),
            ],
            ["reason", "Fault and severity"],
            ["reportedAt", "Reported at (IST)", "datetime-local"],
            [
              "expectedAvailableAt",
              "Estimated return (IST)",
              "datetime-local",
              undefined,
              true,
            ],
          ]}
        />
      )}
    </Workspace>
  );
}
export function Page({ page }: { page: FeaturePage }) {
  const { id } = useParams();
  const owner = useAccount().role === "OWNER";
  return (
    <>
      <PageHeader page={page} />
      <Workspace<Work> path="maintenance/work">
        {(d) => {
          const tasks = d.tasks.filter((t) => !id || t.id === id);
          return (
            <>
              {owner && (
                <>
                  <Link to="/breakdowns" className="text-primary">
                    Breakdown reports
                  </Link>
                  <Action
                    title="Assign preventive service"
                    path="maintenance"
                    fields={[
                      ["equipmentId", "Equipment", d.equipment],
                      [
                        "ruleId",
                        "Matching service rule",
                        d.rules.map((r) => ({
                          id: r.id,
                          name: r.type.name + " · " + r.description,
                        })),
                      ],
                      ["mechanicId", "Mechanic", d.mechanics],
                    ]}
                  />
                  {d.faults.map((f) => (
                    <Action
                      key={f.id}
                      title={"Assign " + f.equipment.name + " · " + f.reason}
                      path="maintenance"
                      values={{ breakdownId: f.id }}
                      fields={[["mechanicId", "Mechanic", d.mechanics]]}
                    />
                  ))}
                  {d.alerts.map((a) => (
                    <Action
                      key={a.id}
                      title={
                        a.equipment.name +
                        " · " +
                        a.rule.description +
                        " due at " +
                        a.dueHours +
                        " h"
                      }
                      path="maintenance"
                      values={{ maintenanceId: a.id }}
                      fields={[["mechanicId", "Mechanic", d.mechanics]]}
                    />
                  ))}
                </>
              )}
              <h2>Repair history and assignments</h2>
              {!tasks.length && <p role="status">No assigned tasks found.</p>}
              {tasks.map((t) => (
                <article key={t.id} className="panel p-4 stack gap-2">
                  <h3>
                    {t.equipment.name} · {t.status}
                  </h3>
                  <p>
                    {t.reason} · {t.equipment.engineHours} h · {t.mechanic}
                  </p>
                  <p>{t.notes}</p>
                  <p>{t.parts.join(", ")}</p>
                  {!owner && !id && (
                    <Link to={"/mechanic/tasks/" + t.id}>View task</Link>
                  )}
                  {t.status === "ASSIGNED" && (
                    <Action
                      title="Start work"
                      path="maintenance/task"
                      values={{ action: "start", taskId: t.id }}
                    />
                  )}
                  {t.status === "IN_PROGRESS" && (
                    <Action
                      title="Submit for inspection"
                      path="maintenance/task"
                      values={{ action: "submit", taskId: t.id }}
                      fields={[["notes", "Work completed"]]}
                    />
                  )}
                  {owner && t.status === "REVIEW" && (
                    <div className="grid sm:grid-cols-2 gap-3">
                      <Action
                        title="Verify successful repair"
                        path="maintenance/task"
                        values={{ action: "verify", taskId: t.id }}
                        fields={[
                          ["notes", "Inspection findings"],
                          ["cost", "Labour cost excluding parts (₹)", "money"],
                        ]}
                      />
                      <Action
                        title="Request rework"
                        path="maintenance/task"
                        values={{ action: "rework", taskId: t.id }}
                        fields={[["notes", "Rework instructions"]]}
                      />
                    </div>
                  )}
                  {owner && t.status === "VERIFIED" && (
                    <Link to={"/fleet/" + t.equipment.id}>
                      Check return to service in Fleet
                    </Link>
                  )}
                </article>
              ))}
            </>
          );
        }}
      </Workspace>
    </>
  );
}
