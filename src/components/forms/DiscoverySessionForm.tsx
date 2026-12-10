'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { useTheme } from '@/context/ThemeContext';
import { FormFieldRenderer } from '@/components/forms/form-fields';
import { MultiEntryButton } from '@/components/primitives/buttons/MultiEntryButton';
import { 
  DiscoverySessionFormData, 
  INITIAL_DISCOVERY_DATA, 
  isClientDetailsValid,
  isProjectDetailsValid,
  isVenueDetailsValid,
  isDiscoveryFormComplete,
} from '@/lib/forms/discovery.schema';
import { EMPTY_PH_ADDRESS } from '@/components/forms/form-fields/types';
import { InfoModal } from '@/components/modals/InfoModal';
import { useCalendarDemo } from '@/hooks/admin/useCalendarDemo';
import { CalendarDemoState, DEMO_EVENT_TYPES, DemoMeetingType, formatDemoDate, formatDemoTime, isAllDayMeetUpAvailable, isMultipleDaysDateAllowed, isPublicDateAllowed, isPublicSlotUnavailable, isQuickAllDayAvailable, meetUpDatesInRange, minutesFromTime, timeFromMinutes } from '@/lib/calendar/calendar-demo';

import { ClientDetailsModal } from './DiscoverySession/ClientDetailsModal';
import { ProjectDetailsModal } from './DiscoverySession/ProjectDetailsModal';
import { MeetupVenueModal } from './DiscoverySession/MeetupVenueModal';
import { CalendarPreview } from './DiscoverySession/CalendarPreview';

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
  const { state: calendarState, update: updateCalendar } = useCalendarDemo();

  const [formData, setFormData] = useState<DiscoverySessionFormData>(INITIAL_DISCOVERY_DATA);
  const [isLoaded, setIsLoaded] = useState(false);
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

  // Load from local storage on mount with safe merging of legacy structures
  useEffect(() => {
    const saved = localStorage.getItem('discovery-session-form');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setFormData({
          ...INITIAL_DISCOVERY_DATA,
          ...parsed,
          address: {
            ...EMPTY_PH_ADDRESS,
            ...(parsed.address || {}),
            country: parsed.address?.country || 'Philippines',
          },
          clientAddress: {
            ...EMPTY_PH_ADDRESS,
            ...(parsed.clientAddress || {}),
            country: parsed.clientAddress?.country || 'Philippines',
          },
          location: typeof parsed.location === 'string' ? parsed.location : (parsed.location?.address || ''),
          date: '',
          endDate: '',
          startTime: '',
          endTime: '',
          bookingMode: 'timed',
        });
      } catch (e) {
        console.error('Failed to parse saved form data', e);
      }
    }
    setIsLoaded(true);
  }, []);

  // Save to local storage on change
  useEffect(() => {
    if (isLoaded) {
      localStorage.setItem('discovery-session-form', JSON.stringify(formData));
    }
  }, [formData, isLoaded]);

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

  function submitDemoRequest() {
    if (submittingRef.current) return;
    submittingRef.current = true;
    if (!canSubmit || !selectedDate || !meetingType) {
      setSelectionError('Complete all required fields and select an available date and time.');
      setIsConfirmationOpen(false);
      submittingRef.current = false;
      return;
    }
    let added = false;
    updateCalendar((current) => {
      if (!selectionAvailable(current, formData)) return current;
      added = true;
      return { ...current, requests: [...current.requests, {
        id: `demo-${crypto.randomUUID()}`,
        name: `${formData.firstName} ${formData.lastName}`.trim(),
        email: formData.email,
        project: formData.projectType || formData.projectCategory,
        meetingType,
        date: selectedDate,
        endDate: formData.bookingMode === 'all-day' ? formData.endDate : undefined,
        kind: formData.bookingMode === 'timed' && selectedTime === 'all-day' ? 'quick-all-day' : formData.bookingMode,
        time: formData.bookingMode === 'all-day' || selectedTime === 'all-day' ? '' : selectedTime ?? '',
        duration: formData.bookingMode === 'all-day' || selectedTime === 'all-day' ? undefined : duration,
        status: 'pending',
        createdAt: new Date().toISOString(),
      }] };
    });
    setIsConfirmationOpen(false);
    if (added) {
      setAllDaySelection(null, null);
      setSubmitted(true);
    } else {
      setSelectionError('That schedule is no longer available. Choose another date or time.');
    }
    submittingRef.current = false;
  }

  // Real-time section validation & dirty change tracking
  const clientValid = isClientDetailsValid(formData);
  const projectValid = isProjectDetailsValid(formData);
  const venueValid = isVenueDetailsValid(formData);
  if (!isLoaded) return null; // Avoid hydration mismatch

  return (
    <div className="w-full max-w-7xl flex-1 min-h-0 max-h-[calc(100vh-80px)] mx-auto overflow-hidden flex flex-col py-3 select-none">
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
            {/* LEFT COLUMN - Form & Modals */}
            <div className="w-full lg:w-1/3 flex flex-col gap-5 justify-start lg:h-full lg:overflow-y-auto pr-2">
              
              <div className="space-y-4">
                <FormFieldRenderer
                  config={{
                    type: 'select',
                    name: 'meetingType',
                    label: 'Meeting Type',
                    placeholder: '[ Select Meeting Type ]',
                    options: [
                      { value: 'meet-up', label: 'Meet-up' },
                      { value: 'online', label: 'Online' }
                    ],
                    required: true
                  }}
                  value={formData.meetingType}
                  onChange={handleChange}
                  isDarkMode={isDarkMode}
                  theme="neutral"
                />

                {formData.meetingType === 'meet-up' && (
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="Meet-up duration">
                    <button type="button" aria-pressed={formData.bookingMode === 'timed'} onClick={() => handleChange('bookingMode', 'timed')} className={`rounded-lg border px-3 py-2 text-caption font-semibold ${formData.bookingMode === 'timed' ? 'border-space-sparkle bg-space-sparkle text-white' : 'border-space-sparkle/30'}`}>Quick Meet-up</button>
                    <button type="button" aria-pressed={formData.bookingMode === 'all-day'} onClick={() => handleChange('bookingMode', 'all-day')} className={`rounded-lg border px-3 py-2 text-caption font-semibold ${formData.bookingMode === 'all-day' ? 'border-space-sparkle bg-space-sparkle text-white' : 'border-space-sparkle/30'}`}>Multiple Days</button>
                  </div>
                )}

                {formData.meetingType === 'online' && (
                  <div className="border border-space-sparkle bg-transparent p-4 rounded-xl flex flex-col justify-center text-left text-caption font-medium min-h-[90px] animate-in fade-in slide-in-from-top-2 duration-300">
                    <span className="font-bold mb-1">Reminders:</span>
                    <ul className="list-disc pl-4 space-y-0.5">
                      <li>Online discovery sessions use Microsoft Teams as the platform for video communications. We will send an invitation link via your specified email.</li>
                      <li>30 minutes maximum only; charges apply once exceeded.</li>
                    </ul>
                  </div>
                )}
                {formData.meetingType === 'meet-up' && (
                  <div className="border border-space-sparkle bg-transparent p-4 rounded-xl flex flex-col justify-center text-left text-caption font-medium min-h-[90px] animate-in fade-in slide-in-from-top-2 duration-300">
                    <span className="font-bold mb-1">Reminders:</span>
                    <ul className="list-disc pl-4 space-y-0.5">
                      <li>Charges apply. Different rates apply within and outside Metro Manila.</li>
                    </ul>
                  </div>
                )}
              </div>

              <div className="space-y-3 pt-2">
                <MultiEntryButton 
                  fieldLabel="Client Details"
                  label={formData.firstName || formData.email ? "Edit Client Details" : "Add Client Details"} 
                  count={clientValid ? 1 : 0} 
                  showCheck={clientValid}
                  onClick={() => setIsClientModalOpen(true)} 
                  isDarkMode={isDarkMode} 
                />

                <MultiEntryButton 
                  fieldLabel="Project Details"
                  label={formData.projectCategory ? "Edit Project Details" : "Add Project Details"} 
                  count={projectValid ? 1 : 0} 
                  showCheck={projectValid}
                  onClick={() => setIsProjectModalOpen(true)} 
                  isDarkMode={isDarkMode} 
                />

                {formData.meetingType === 'meet-up' && (
                  <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
                    <MultiEntryButton 
                      fieldLabel="Venue Details"
                      label={formData.venue || (typeof formData.location === 'string' && formData.location) ? "Edit Venue Details" : "Add Venue Details"} 
                      count={venueValid ? 1 : 0} 
                      showCheck={venueValid}
                      onClick={() => setIsVenueModalOpen(true)} 
                      isDarkMode={isDarkMode} 
                    />
                  </motion.div>
                )}
              </div>
            </div>

            {/* Native booking calendar in demo mode until Microsoft 365 is connected. */}
            <div className="w-full lg:w-2/3 flex flex-col lg:h-full overflow-y-auto no-scrollbar pl-0 lg:pl-4 border-t lg:border-t-0 border-space-sparkle/10 pt-6 lg:pt-0 min-h-[700px] lg:min-h-0">
              <CalendarPreview state={calendarState} meetingType={meetingType} bookingMode={formData.bookingMode} selectedDate={selectedDate} selectedEndDate={selectedEndDate} selectedTime={selectedTime}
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
        closeLabel="Add demo request"
        isCloseDisabled={!canSubmit}
        onConfirm={submitDemoRequest}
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
          <p className="text-mini opacity-65">This adds a demo request in this browser. No invitation will be sent.</p>
          <button type="button" onClick={() => setIsConfirmationOpen(false)} className="shrink-0 text-caption font-semibold text-space-sparkle underline">Cancel</button>
        </div>
      </InfoModal>
    </div>
  );
};
