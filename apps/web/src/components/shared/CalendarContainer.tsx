import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import { addMinutes } from "date-fns";
import type { Row } from "@agriflow/shared";
// Feed Kolkata wall-clock times into FullCalendar's UTC view to avoid host-zone drift.
function local(value: string) {
  return addMinutes(new Date(value), 330).toISOString();
}
export function CalendarContainer({ rows }: { rows: Row[] }) {
  const events = rows.map((r) => ({
    title: r.title + " · " + r.values.Operator,
    start: local(r.values.Start),
    end: local(r.values.End),
  }));
  return (
    <section className="panel p-3 min-w-0">
      <p className="muted mb-2">Asia/Kolkata · Current results</p>
      <FullCalendar
        plugins={[timeGridPlugin]}
        timeZone="UTC"
        initialDate={events[0]?.start}
        initialView={window.innerWidth < 700 ? "timeGridDay" : "timeGridWeek"}
        height={500}
        slotMinTime="05:00:00"
        slotMaxTime="22:00:00"
        allDaySlot={false}
        headerToolbar={{
          left: "prev,next today",
          center: "title",
          right: "timeGridDay,timeGridWeek",
        }}
        events={events}
      />
    </section>
  );
}
