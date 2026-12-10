'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { Button } from '@/components/primitives/buttons/Button';
import { hasInput, isEmailInputValid, isFullAddressComplete } from '@/lib/forms/modalValidation';
import { TextField } from '@/components/forms/form-fields';
import { AddressField } from '@/components/forms/form-fields/AddressField';
import { PhAddress, EMPTY_PH_ADDRESS } from '@/components/forms/form-fields/types';
import { isAddressComplete } from '@/lib/forms/career.schema';
import { hasMinText, isPhoneValid, normalizePhone } from '@/lib/forms/inputValidation';

interface EmergencyContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    name: string,
    relationship: string,
    number: string,
    landline: string,
    email: string,
    sameAsApplicant: boolean,
    address: PhAddress
  ) => void;
  initialName: string;
  initialRelationship: string;
  initialNumber: string;
  initialLandline: string;
  initialEmail: string;
  initialSameAsApplicant: boolean;
  initialAddress?: PhAddress;
  applicantAddress?: PhAddress;
  isDarkMode: boolean;
}

export const EmergencyContactModal: React.FC<EmergencyContactModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialName,
  initialRelationship,
  initialNumber,
  initialLandline,
  initialEmail,
  initialSameAsApplicant,
  initialAddress,
  applicantAddress,
  isDarkMode,
}) => {
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [number, setNumber] = useState('');
  const [landline, setLandline] = useState('');
  const [email, setEmail] = useState('');
  const [sameAsApplicant, setSameAsApplicant] = useState(true);
  const [address, setAddress] = useState<PhAddress>(EMPTY_PH_ADDRESS);

  useEffect(() => {
    if (isOpen) {
      setName(initialName || '');
      setRelationship(initialRelationship || '');
      setNumber(initialNumber || '');
      setLandline(initialLandline || '');
      setEmail(initialEmail || '');
      setSameAsApplicant(initialSameAsApplicant ?? true);
      setAddress(initialAddress || EMPTY_PH_ADDRESS);
    }
  }, [isOpen, initialName, initialRelationship, initialNumber, initialLandline, initialEmail, initialSameAsApplicant, initialAddress]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  const isEmailValid = isEmailInputValid(email);
  const isApplicantAddressValid = isAddressComplete(applicantAddress);
  const isAddressValid = sameAsApplicant ? isApplicantAddressValid : isFullAddressComplete(address);

  const isSaveDisabled = 
    !hasMinText(name) ||
    !hasMinText(relationship) ||
    !isPhoneValid(number) ||
    !isPhoneValid(landline) ||
    !isEmailValid || 
    !isAddressValid;

  const handleSave = () => {
    const finalAddress = sameAsApplicant ? (applicantAddress || EMPTY_PH_ADDRESS) : address;
    onSave(name, relationship, normalizePhone(number), normalizePhone(landline), email, sameAsApplicant, finalAddress);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-10">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-md cursor-pointer"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full max-w-md max-h-[85vh] flex flex-col rounded-lg shadow-2xl border z-10 overflow-hidden ${
              isDarkMode ? 'bg-vintage-charcoal border-space-sparkle/30 text-bright-gray' : 'bg-white border-space-sparkle/20 text-vintage-charcoal'
            }`}
          >
            <div className={`flex items-center justify-between px-6 py-5 sticky top-0 z-20 backdrop-blur-md ${isDarkMode ? 'bg-vintage-charcoal/95' : 'bg-white/95'}`}>
              <div className="flex items-center gap-3">
                <div>
                  <h2 className="text-h2 font-sans font-bold tracking-tight lowercase">Emergency Contact</h2>
                  <p className="text-mini opacity-60 font-sans uppercase tracking-wider">Provide primary emergency details</p>
                </div>
              </div>
              <button onClick={onClose} className={`p-2 transition-colors cursor-pointer ${isDarkMode ? 'hover:bg-white/10 text-bright-gray/80 hover:text-white' : 'hover:bg-vintage-charcoal/10 text-vintage-charcoal/80 hover:text-vintage-charcoal'}`}>
                <X size={20} />
              </button>
            </div>

            <div className="p-6 sm:p-8 overflow-y-auto space-y-6">
              <TextField
                name="emergency-name"
                label="Name"
                value={name}
                placeholder=""
                onChange={(_, val) => setName(val)}
                isDarkMode={isDarkMode}
                theme="neutral"
                required
              />
              <TextField
                name="emergency-relationship"
                label="Relationship"
                value={relationship}
                placeholder="e.g. Parent, Spouse, Sibling"
                onChange={(_, val) => setRelationship(val)}
                isDarkMode={isDarkMode}
                theme="neutral"
                required
              />
              <TextField
                type="tel"
                name="emergency-number"
                label="Phone Number"
                value={number}
                placeholder="e.g. 0917XXXXXXX"
                onChange={(_, val) => setNumber(val)}
                isDarkMode={isDarkMode}
                theme="neutral"
                required
              />
              <TextField
                type="tel"
                name="emergency-landline"
                label="Landline"
                value={landline}
                placeholder=""
                onChange={(_, val) => setLandline(val)}
                isDarkMode={isDarkMode}
                theme="neutral"
                required
              />
              <TextField
                type="email"
                name="emergency-email"
                label="Email"
                value={email}
                placeholder=""
                onChange={(_, val) => setEmail(val)}
                isDarkMode={isDarkMode}
                theme="neutral"
                required
              />
              
              <div className="space-y-4 pt-2">
                <label className="flex items-center gap-2 text-caption cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sameAsApplicant}
                    onChange={(e) => setSameAsApplicant(e.target.checked)}
                    className="h-4 w-4 accent-space-sparkle cursor-pointer"
                  />
                  Same as applicant's address
                </label>

                {sameAsApplicant && !isApplicantAddressValid && (
                  <p className="text-micro text-amber-500 font-medium">
                    Please complete the required address fields on the main form first, or uncheck this option to enter an address below.
                  </p>
                )}

                {!sameAsApplicant && (
                  <AddressField
                    name="emergencyContactAddress"
                    value={address}
                    onChange={(_, val) => setAddress(val)}
                    isDarkMode={isDarkMode}
                    theme="neutral"
                    columns={1}
                    required
                    requireAllFields
                  />
                )}
              </div>
            </div>

            <div className={`p-4 px-6 border-t flex justify-end sticky bottom-0 z-20 backdrop-blur-md ${isDarkMode ? 'bg-vintage-charcoal/95 border-space-sparkle/20' : 'bg-white/95 border-space-sparkle/15'}`}>
              <Button
                label="Save Emergency Contact"
                onClick={handleSave}
                disabled={isSaveDisabled}
                type={isDarkMode ? 'outline' : 'filled'}
                className="!rounded-xl !py-2 !px-6"
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
