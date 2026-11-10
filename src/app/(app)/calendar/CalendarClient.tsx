"use client";

import dynamic from "next/dynamic";

// FullCalendar measures the DOM, so render it only in the browser.
const CalendarView = dynamic(() => import("./CalendarView"), {
  ssr: false,
  loading: () => <div className="h-[600px] animate-pulse rounded-lg border border-slate-200 bg-white" aria-label="Loading calendar" />,
});

export default CalendarView;
