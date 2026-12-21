'use client';

import { toast } from 'sonner';
import { SubmissionSuccess } from './SubmissionSuccess';

import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { useTheme } from '@/context/ThemeContext';
import { 
  DiscoverySessionFormData, 
  INITIAL_DISCOVERY_DATA, 
  isDiscoveryFormComplete,
} from '@/lib/forms/discovery.schema';
import { InfoModal } from '@/components/modals/InfoModal';
import { useCalendarData } from '@/hooks/admin/useCalendarData';
import { CalendarDemoState, DEMO_EVENT_TYPES, DemoMeetingType, formatDemoDate, formatDemoTime, isAllDayMeetUpAvailable, isMultipleDaysDateAllowed, isPublicDateAllowed, isPublicSlotUnavailable, isQuickAllDayAvailable, meetUpDatesInRange, minutesFromTime, timeFromMinutes } from '@/lib/calendar/calendar-demo';

import { ClientDetailsModal } from './DiscoverySession/ClientDetailsModal';
import { ProjectDetailsModal } from './DiscoverySession/ProjectDetailsModal';
import { MeetupVenueModal } from './DiscoverySession/MeetupVenueModal';
import { CalendarPreview } from './DiscoverySession/CalendarPreview';
import { DiscoveryIntakePanel } from './DiscoverySession/DiscoveryIntakePanel';

function selectionAvailable(state: CalendarDemoState, data: DiscoverySessionFormData): boolean {
  if (!data.date || !data.meetingType) return false;
  return data.bookingMode === 'all-day'
    ? Boolean(data.endDate && isAllDayMeetUpAvailable(state, data.date, data.endDate))
    : data.startTime === 'all-day'
      ? data.meetingType === 'meet-up' && isQuickAllDayAvailable(state, data.date)
      : Boolean(data.startTime && !isPublicSlotUnavailable(state, data.date, data.startTime, data.meetingType));
}

export const DiscoverySessionForm: React.FC = () => {
  const { isDarkMode } = useTheme();
  const { state: calendarState, error: calendarError, refresh: refreshCalendar } = useCalendarData('public');

  const [formData, setFormData] = useState<DiscoverySessionFormData>(INITIAL_DISCOVERY_DATA);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedEndDate, setSelectedEndDate] = useState<string | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [selectionError, setSelectionError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [isConfirmationOpen, setIsConfirmationOpen] = useState(false);
  const [, setClockTick] = useState(0);
  const submittingRef = useRef(false);

  // Modals state
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [isVenueModalOpen, setIsVenueModalOpen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockTick((value) => value + 1);
      if (selectedDate && formData.meetingType && !(formData.bookingMode === 'all-day' ? isMultipleDaysDateAllowed(selectedDate) : isPublicDateAllowed(selectedDate, formData.meetingType))) {
        setSelectedDate(null);
        setSelectedEndDate(null);
        setSelectedTime(null);
        setFormData((previous) => ({ ...previous, date: '', endDate: '', startTime: '', endTime: '' }));
        setIsConfirmationOpen(false);
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [selectedDate, formData.meetingType, formData.bookingMode]);

  const handleChange = (name: string, value: any) => {
    if ((name === 'meetingType' || name === 'bookingMode') && value !== formData[name]) {
      setSelectedDate(null);
      setSelectedEndDate(null);
      setSelectedTime(null);
      setSelectionError('');
      setSubmitted(false);
      setIsConfirmationOpen(false);
      setFormData((previous) => ({ ...previous, [name]: value, ...(name === 'meetingType' ? { bookingMode: 'timed' } : {}), date: '', endDate: '', startTime: '', endTime: '' }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  function setTimedSelection(date: string | null, time: string | null) {
    const duration = formData.meetingType ? DEMO_EVENT_TYPES[formData.meetingType].duration : 0;
    setSelectedDate(date);
    setSelectedEndDate(null);
    setSelectedTime(time);
    setFormData((previous) => ({
      ...previous,
      date: date ?? '',
      endDate: '',
      startTime: time ?? '',
      endTime: time && time !== 'all-day' ? timeFromMinutes(minutesFromTime(time) + duration) : '',
    }));
    setSelectionError('');
    setSubmitted(false);
  }

  function setAllDaySelection(start: string | null, end: string | null) {
    setSelectedDate(start);
    setSelectedEndDate(end);
    setSelectedTime(null);
    setFormData((previous) => ({ ...previous, date: start ?? '', endDate: end ?? '', startTime: '', endTime: '' }));
    setSelectionError('');
    setSubmitted(false);
  }

  function handleDateClick(date: string | null) {
    if (formData.bookingMode !== 'all-day') {
      setTimedSelection(date, null);
      return;
    }
    if (!date) {
      setAllDaySelection(null, null);
      return;
    }
    if (!calendarState || !formData.meetingType) return;
    if (selectedDate === date) {
      setAllDaySelection(null, null);
      return;
    }
    const start = selectedDate && date >= selectedDate ? selectedDate : date;
    const end = selectedDate && date < selectedDate ? selectedDate : date;
    if (!isAllDayMeetUpAvailable(calendarState, start, end)) {
      setSelectionError('That date span conflicts with another request or block. Choose another span.');
      return;
    }
    setAllDaySelection(start, end);
  }

  function handleDateRange(start: string, end: string) {
    if (!calendarState || formData.bookingMode !== 'all-day') return;
    const first = start < end ? start : end;
    const last = start > end ? start : end;
    if (!isAllDayMeetUpAvailable(calendarState, first, last)) {
      setSelectionError('That date span conflicts with another request or block. Choose another span.');
      return;
    }
    setAllDaySelection(first, last);
  }

  function handleSlotClick(date: string, time: string) {
    if (!formData.meetingType || !calendarState || date !== selectedDate) return;
    if (time === 'all-day' ? !isQuickAllDayAvailable(calendarState, date) : isPublicSlotUnavailable(calendarState, date, time, formData.meetingType)) {
      setSelectionError('That time is no longer available. Choose another timeslot.');
      return;
    }
    setTimedSelection(date, time === selectedTime ? null : time);
  }

  const meetingType: DemoMeetingType | null = formData.meetingType || null;
  const canSubmit = Boolean(calendarState && isDiscoveryFormComplete(formData) && selectedDate === formData.date &&
    (formData.bookingMode === 'all-day' ? selectedEndDate === formData.endDate : selectedTime === formData.startTime) &&
    selectionAvailable(calendarState, formData));
  const duration = meetingType && formData.bookingMode === 'timed' ? DEMO_EVENT_TYPES[meetingType].duration : 0;

  async function submitRequest() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    if (!canSubmit || !selectedDate || !meetingType) {
      setSelectionError('Complete all required fields and select an available date and time.');
      setIsConfirmationOpen(false);
      submittingRef.current = false;
      return;
    }
    try {
      const response = await fetch('/api/calendar/bookings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(formData),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to submit your request. Please try again.');
      setIsConfirmationOpen(false);
      setAllDaySelection(null, null);
      setSubmitted(true);
      toast.success('Discovery session request submitted successfully.');
      await refreshCalendar();
    } catch (error) {
      setIsConfirmationOpen(false);
      setSelectionError(error instanceof Error ? error.message : 'Unable to submit your request.');
      await refreshCalendar();
    } finally {
      submittingRef.current = false;
    }
  }

  if (submitted) return <SubmissionSuccess title="Discovery Session Request Submitted" message="Thank you for scheduling a discovery session with ATBP Collaborative. Our team will review your requested schedule and contact you to confirm the session and meeting details." />;

  return (
    <div className="w-full flex-1 min-h-0 max-h-[calc(100vh-80px)] mx-auto overflow-hidden flex flex-col py-3 select-none">
      {/* Title Header */}
      <div className="mb-3 lg:mb-2 shrink-0 flex flex-col md:flex-row md:justify-between md:items-start gap-4 px-4 sm:px-8">
        <div>
          <h1 className="font-sans text-h1 font-bold tracking-tight leading-none lowercase">
            schedule a discovery session
          </h1>
          <p className="text-caption sm:text-body font-light opacity-80 mt-1 lowercase">
            for project intake, site feasibility & spatial planning consultations
          </p>
        </div>
        <button type="button" onClick={() => setIsConfirmationOpen(true)} disabled={!canSubmit}
          className="shrink-0 rounded-xl bg-space-sparkle px-5 py-2.5 text-caption font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer">
          Schedule Your Session
        </button>
      </div>

          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full flex-1 flex flex-col lg:flex-row gap-6 lg:gap-8 min-h-0 overflow-y-auto lg:overflow-hidden px-4 sm:px-8 pb-2"
          >
            <div className="w-full lg:w-1/3 flex flex-col gap-5 justify-start lg:h-full lg:overflow-y-auto pr-2">
              <DiscoveryIntakePanel formData={formData} isDarkMode={isDarkMode} handleChange={handleChange}
                onClientDetails={() => setIsClientModalOpen(true)} onProjectDetails={() => setIsProjectModalOpen(true)} onVenueDetails={() => setIsVenueModalOpen(true)} />
            </div>

            {/* Native booking calendar backed by Supabase. */}
            <div className="w-full lg:w-2/3 flex flex-col lg:h-full overflow-y-auto no-scrollbar pl-0 lg:pl-4 border-t lg:border-t-0 border-space-sparkle/10 pt-6 lg:pt-0 min-h-[700px] lg:min-h-0">
              <CalendarPreview state={calendarState} error={calendarError} meetingType={meetingType} bookingMode={formData.bookingMode} selectedDate={selectedDate} selectedEndDate={selectedEndDate} selectedTime={selectedTime}
                onDateClick={handleDateClick} onDateRange={handleDateRange} onSlotClick={handleSlotClick} selectionError={selectionError} submitted={submitted} />
            </div>
          </motion.div>

      <ClientDetailsModal 
        isOpen={isClientModalOpen}
        onClose={() => setIsClientModalOpen(false)}
        isDarkMode={isDarkMode}
        formData={formData}
        handleChange={handleChange}
      />

      <ProjectDetailsModal 
        isOpen={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        isDarkMode={isDarkMode}
        formData={formData}
        handleChange={handleChange}
      />

      <MeetupVenueModal 
        isOpen={isVenueModalOpen}
        onClose={() => setIsVenueModalOpen(false)}
        isDarkMode={isDarkMode}
        formData={formData}
        handleChange={handleChange}
      />
      <InfoModal
        isOpen={isConfirmationOpen}
        onClose={() => setIsConfirmationOpen(false)}
        isDarkMode={isDarkMode}
        title="Confirm discovery session"
        subtitle="Review your selected schedule"
        closeLabel="Submit request"
        isCloseDisabled={!canSubmit}
        onConfirm={submitRequest}
      >
        <dl className="divide-y divide-space-sparkle/10 border-y border-space-sparkle/10 text-caption">
          <div className="flex justify-between gap-5 py-3"><dt>Date</dt><dd className="text-right font-semibold">{selectedDate ? `${formatDemoDate(selectedDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}${formData.bookingMode === 'all-day' && selectedEndDate && selectedEndDate !== selectedDate ? ` – ${formatDemoDate(selectedEndDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}` : ''}` : '—'}</dd></div>
          {formData.bookingMode === 'all-day' ? <div className="flex justify-between gap-5 py-3"><dt>Schedule</dt><dd className="text-right font-semibold">Multiple Days · {selectedDate && selectedEndDate ? meetUpDatesInRange(selectedDate, selectedEndDate).length : 0} day(s)</dd></div> : formData.startTime === 'all-day' ? <div className="flex justify-between gap-5 py-3"><dt>Schedule</dt><dd className="text-right font-semibold">All Day · all three slots</dd></div> : <>
            <div className="flex justify-between gap-5 py-3"><dt>Time</dt><dd className="text-right font-semibold">{formData.startTime && formData.endTime ? `${formatDemoTime(formData.startTime)}–${formatDemoTime(formData.endTime)} · Manila time` : '—'}</dd></div>
            <div className="flex justify-between gap-5 py-3"><dt>Duration</dt><dd className="text-right font-semibold">{duration} minutes</dd></div>
          </>}
          <div className="flex justify-between gap-5 py-3"><dt>Mode</dt><dd className="text-right font-semibold">{meetingType === 'meet-up' ? 'Meet-up' : meetingType === 'online' ? 'Online' : '—'}</dd></div>
        </dl>
        <div className="flex justify-between gap-3">
          <p className="text-mini opacity-65">Your request will be saved for admin review. A calendar invitation is not sent yet.</p>
          <button type="button" onClick={() => setIsConfirmationOpen(false)} className="shrink-0 text-caption font-semibold text-space-sparkle underline">Cancel</button>
        </div>
      </InfoModal>
    </div>
  );
};
